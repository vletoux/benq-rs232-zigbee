// RS232 <-> Zigbee bridge for a BenQ MH560C projector (Zigbee2MQTT).
// Hardware: Seeed XIAO ESP32-C6 + Joy-IT COM-TTL-RS232 (SP3232E) + female DB9.
//
// "Serial over Zigbee": a manufacturer-specific cluster 0xFC00 on endpoint 10.
//   attribute 0x0000 "command"  (string, write): BenQ command, e.g. "*pow=?#"
//   attribute 0x0001 "response" (string, read + report): last line received from the projector
// Includes a Zigbee OTA client for later updates.
//
// Pins (measured): Joy-IT TTL output on D6 (GPIO16), input on D7 (GPIO17).
//
// Build: board XIAO_ESP32C6, ZigbeeMode=zczr, PartitionScheme=zigbee_zczr, CDCOnBoot=cdc.
// Hold BOOT for 3 s: Zigbee factory reset (re-pairing).

#ifndef ZIGBEE_MODE_ZCZR
#error "Select Tools > Zigbee mode > Zigbee ZCZR (coordinator/router)"
#endif

#include "Zigbee.h"
#include "driver/gpio.h"
#include "ezbee/zha.h"
#include "ezbee/zcl/cluster/custom.h"

// ---- OTA ----
#define OTA_UPGRADE_MANUFACTURER            0x1001
#define OTA_UPGRADE_IMAGE_TYPE              0xBE01
#define OTA_UPGRADE_RUNNING_FILE_VERSION    0x00000001
#define OTA_UPGRADE_DOWNLOADED_FILE_VERSION 0xFFFFFFFF
#define OTA_UPGRADE_HW_VERSION              0x0001

// ---- Settings ----
static const uint32_t BENQ_BAUD = 115200;
static const int PIN_RX = 16;  // D6 <- Joy-IT TTL output
static const int PIN_TX = 17;  // D7 -> Joy-IT TTL input
static const bool USE_EXTERNAL_ANTENNA = false;

static const uint8_t EP_BENQ = 10;
static const uint16_t BENQ_CLUSTER_ID = 0xFC00;
static const uint16_t ATTR_COMMAND = 0x0000;
static const uint16_t ATTR_RESPONSE = 0x0001;
static const uint8_t ZSTR_MAX = 64;

HardwareSerial &BenQ = Serial0;  // UART0 (UART1 misbehaves while Zigbee is running)
QueueHandle_t cmdQueue;

struct CmdMsg {
  char text[ZSTR_MAX + 1];
};

static void customInit(uint8_t) {}
static void customDeinit(uint8_t) {}

class ZigbeeBenqBridge : public ZigbeeEP {
public:
  ZigbeeBenqBridge(uint8_t endpoint) : ZigbeeEP(endpoint) {
    _device_id = EZB_ZHA_CUSTOM_GATEWAY_DEVICE_ID;
    _ep_config = {.ep_id = _endpoint, .app_profile_id = EZB_AF_HA_PROFILE_ID, .app_device_id = _device_id, .app_device_version = 0, .reserved = 0};
    _ep_desc = ezb_af_create_endpoint_desc(&_ep_config);
    ezb_af_endpoint_add_cluster_desc(_ep_desc, ezb_zcl_basic_create_cluster_desc(nullptr, EZB_ZCL_CLUSTER_SERVER));
    ezb_af_endpoint_add_cluster_desc(_ep_desc, ezb_zcl_identify_create_cluster_desc(nullptr, EZB_ZCL_CLUSTER_SERVER));

    ezb_zcl_custom_cluster_config_t cfg = {.cluster_id = BENQ_CLUSTER_ID, .init_func = customInit, .deinit_func = customDeinit};
    ezb_zcl_cluster_desc_t cluster = ezb_zcl_custom_create_cluster_desc(&cfg, EZB_ZCL_CLUSTER_SERVER);
    uint8_t init[ZSTR_MAX + 1];
    init[0] = ZSTR_MAX;
    memset(init + 1, ' ', ZSTR_MAX);
    ezb_zcl_custom_cluster_desc_add_attr(cluster, ATTR_COMMAND, EZB_ZCL_ATTR_TYPE_STRING, EZB_ZCL_ATTR_ACCESS_READ | EZB_ZCL_ATTR_ACCESS_WRITE, init);
    ezb_zcl_custom_cluster_desc_add_attr(cluster, ATTR_RESPONSE, EZB_ZCL_ATTR_TYPE_STRING, EZB_ZCL_ATTR_ACCESS_READ | EZB_ZCL_ATTR_ACCESS_REPORTING, init);
    ezb_af_endpoint_add_cluster_desc(_ep_desc, cluster);
  }

  void zbAttributeSet(const ezb_zcl_set_attr_value_message_t *message) override {
    if (message->info.cluster_id != BENQ_CLUSTER_ID || message->in.attribute.id != ATTR_COMMAND) return;
    const uint8_t *v = (const uint8_t *)message->in.attribute.data.value;
    if (!v) return;
    CmdMsg m;
    uint8_t len = v[0] > ZSTR_MAX ? ZSTR_MAX : v[0];
    memcpy(m.text, v + 1, len);
    m.text[len] = 0;
    xQueueSend(cmdQueue, &m, 0);
  }

  bool publishResponse(const String &line) {
    uint8_t buf[ZSTR_MAX + 1];
    uint8_t len = line.length() > ZSTR_MAX ? ZSTR_MAX : line.length();
    buf[0] = len;
    memcpy(buf + 1, line.c_str(), len);
    if (setClusterAttribute(BENQ_CLUSTER_ID, EZB_ZCL_CLUSTER_SERVER, ATTR_RESPONSE, buf, false) != EZB_ZCL_STATUS_SUCCESS) {
      Serial.println("Failed to update response attribute");
      return false;
    }
    ezb_zcl_report_attr_cmd_t r;
    memset(&r, 0, sizeof(r));
    ezb_address_set_short(&r.cmd_ctrl.dst_addr, 0x0000);  // coordinator
    r.cmd_ctrl.dst_ep = 1;
    r.cmd_ctrl.src_ep = _endpoint;
    r.cmd_ctrl.cluster_id = BENQ_CLUSTER_ID;
    r.cmd_ctrl.manuf_code = EZB_ZCL_STD_MANUF_CODE;
    r.cmd_ctrl.fc.direction = EZB_ZCL_CMD_DIRECTION_TO_CLI;
    r.payload.attr_id = ATTR_RESPONSE;
    return reportClusterAttribute(&r);
  }
};

ZigbeeBenqBridge zbBenq(EP_BENQ);
volatile bool otaRunning = false;

void benqSend(const char *cmd) {
  BenQ.print('\r');
  BenQ.print(cmd);
  BenQ.print('\r');
  Serial.printf(">> %s\n", cmd);
}

void setup() {
  Serial.begin(115200);

  cmdQueue = xQueueCreate(8, sizeof(CmdMsg));
  BenQ.begin(BENQ_BAUD, SERIAL_8N1, PIN_RX, PIN_TX);  // required: without this init, the reconfiguration after Zigbee.begin() receives nothing

  pinMode(3, OUTPUT);
  digitalWrite(3, LOW);  // enable the RF switch
  pinMode(14, OUTPUT);
  digitalWrite(14, USE_EXTERNAL_ANTENNA ? HIGH : LOW);
  pinMode(BOOT_PIN, INPUT_PULLUP);

  if (!Zigbee.role(ZIGBEE_ROUTER)) {
    Serial.println("Zigbee init failed, restarting");
    delay(1000);
    ESP.restart();
  }
  zbBenq.setManufacturerAndModel("DIY", "BenQ-RS232-Bridge");
  zbBenq.setPowerSource(ZB_POWER_SOURCE_MAINS);
  zbBenq.addOTAClient(OTA_UPGRADE_RUNNING_FILE_VERSION, OTA_UPGRADE_DOWNLOADED_FILE_VERSION, OTA_UPGRADE_HW_VERSION, OTA_UPGRADE_MANUFACTURER,
                      OTA_UPGRADE_IMAGE_TYPE);
  zbBenq.onOTAStateChange([](bool active) { otaRunning = active; });
  Zigbee.addEndpoint(&zbBenq);

  Serial.println("Starting Zigbee (router)...");
  if (!Zigbee.begin()) {
    Serial.println("Zigbee start failed, restarting");
    delay(1000);
    ESP.restart();
  }
  Serial.println("Zigbee started, waiting for network");

  // Zigbee.begin() breaks the UART: reconfigure it after the stack has started.
  BenQ.end();
  gpio_reset_pin((gpio_num_t)PIN_RX);
  gpio_reset_pin((gpio_num_t)PIN_TX);
  BenQ.begin(BENQ_BAUD, SERIAL_8N1, PIN_RX, PIN_TX);
}

void loop() {
  static bool otaRequested = false;
  if (!otaRequested && Zigbee.connected()) {
    otaRequested = true;
    Serial.println("Connected to Zigbee network");
    zbBenq.requestOTAUpdate();
  }

  CmdMsg m;
  while (xQueueReceive(cmdQueue, &m, 0) == pdTRUE) {
    String s(m.text);
    s.trim();
    if (s.length()) benqSend(s.c_str());
  }

  static String rx;
  while (BenQ.available()) {
    char c = BenQ.read();
    if (c == '\r' || c == '\n') {
      rx.trim();
      if (rx.length() && rx != ">") {
        Serial.printf("<< %s\n", rx.c_str());
        if (Zigbee.connected()) zbBenq.publishResponse(rx);
      }
      rx = "";
    } else if (rx.length() < 200) {
      rx += c;
    }
  }

  static String usb;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r' || c == '\n') {
      usb.trim();
      if (usb.length()) benqSend(usb.c_str());
      usb = "";
    } else {
      usb += c;
    }
  }

  if (digitalRead(BOOT_PIN) == LOW) {
    uint32_t t = millis();
    while (digitalRead(BOOT_PIN) == LOW) {
      delay(50);
      if (millis() - t > 3000 && !otaRunning) {
        Serial.println("Zigbee reset and restart");
        Zigbee.factoryReset();
      }
    }
  }
  delay(5);
}
