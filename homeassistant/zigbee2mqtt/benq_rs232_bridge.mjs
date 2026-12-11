// Zigbee2MQTT external converter: RS232 <-> Zigbee bridge for a BenQ MH560C projector.
// The firmware (benq_zigbee.ino) exposes a manufacturer-specific cluster 0xFC00 on endpoint 10:
//   attribute 0 (string): BenQ command written by Z2M, e.g. "*pow=?#"
//   attribute 1 (string): last line received from the projector, e.g. "*POW=ON#"
// The exposes follow the RS232 command table of the BenQ manual exactly.

import * as exposes from 'zigbee-herdsman-converters/lib/exposes';

const e = exposes.presets;
const ea = exposes.access;

const CLUSTER = 0xfc00;
const ATTR_CMD = 0;
const ATTR_RESP = 1;
const ZCL_CHAR_STR = 0x42;
const ENDPOINT = 10;
const POLL_INTERVAL_MS = 30000;

// ---- BenQ command table (MH560C manual, "RS232 command") ----
// kind: bin (on/off/?), enum (values/?), num (+/-/value/?), ro (read-only)
const DEFS = [
    // General
    {cmd: 'pow', prop: 'power', kind: 'bin', label: 'Power'},
    {cmd: 'sour', prop: 'source', kind: 'enum', values: ['hdmi', 'smartsystem'], label: 'Source'},
    {cmd: 'mute', prop: 'mute', kind: 'bin', label: 'Mute'},
    {cmd: 'vol', prop: 'volume', kind: 'num', min: 0, max: 20, label: 'Volume'},
    {cmd: 'appmod', prop: 'picture_mode', kind: 'enum', values: ['bright', 'livingroom', 'game', 'cine', 'user1', 'user2', 'threed', 'sport'], label: 'Picture mode'},
    {cmd: 'con', prop: 'contrast', kind: 'num', label: 'Contrast'},
    {cmd: 'bri', prop: 'brightness', kind: 'num', label: 'Brightness'},
    {cmd: 'sharp', prop: 'sharpness', kind: 'num', label: 'Sharpness'},
    {cmd: 'ct', prop: 'color_temperature', kind: 'enum', values: ['warm', 'normal', 'cool', 'native'], label: 'Color temperature'},
    {cmd: 'asp', prop: 'aspect_ratio', kind: 'enum', values: ['4:3', '16:9', 'AUTO'], label: 'Aspect ratio'},
    {cmd: 'BC', prop: 'brilliant_color', kind: 'bin', cat: 'config', label: 'BrilliantColor'},
    {cmd: 'qcool', prop: 'quick_cooling', kind: 'bin', cat: 'config', label: 'Quick cooling'},
    {cmd: 'QAS', prop: 'quick_auto_search', kind: 'bin', cat: 'config', label: 'Quick auto search'},
    {cmd: 'directpower', prop: 'direct_power_on', kind: 'bin', cat: 'config', label: 'Direct power on'},
    {cmd: 'autopower', prop: 'signal_power_on', kind: 'bin', cat: 'config', label: 'Signal power on'},
    {cmd: 'pp', prop: 'projector_position', kind: 'enum', values: ['FT', 'RE', 'RC', 'FC'], cat: 'config', label: 'Projector position'},
    {cmd: 'baud', prop: 'baud_rate', kind: 'enum', values: ['9600', '14400', '19200', '38400', '57600', '115200'], cat: 'config',
        label: 'Baud rate', desc: 'Warning: the Zigbee bridge talks at 115200. Changing this value breaks the link.'},
    {cmd: 'ltim', prop: 'light_hours', kind: 'ro', type: 'num', unit: 'h', cat: 'diagnostic', label: 'Light usage time'},
    {cmd: 'lampm', prop: 'light_mode', kind: 'enum', values: ['lnor', 'eco', 'seco', 'seco2'], label: 'Light mode'},
    {cmd: 'modelname', prop: 'model_name', kind: 'ro', type: 'text', cat: 'diagnostic', label: 'Model'},
    {cmd: 'sysfwversion', prop: 'firmware_version', kind: 'ro', type: 'text', cat: 'diagnostic', label: 'Firmware version'},
    {cmd: 'blank', prop: 'blank', kind: 'bin', label: 'Blank (ECO BLANK)'},
    {cmd: 'menu', prop: 'menu', kind: 'bin', label: 'Menu OSD'},
    {cmd: 'sourmenu', prop: 'source_menu', kind: 'bin', label: 'Source menu'},
    {cmd: '3d', prop: 'mode_3d', kind: 'enum', values: ['off', 'auto', 'tb', 'fs', 'fp', 'sbs', 'da', 'iv'], label: '3D mode'},
    {cmd: 'ins', prop: 'instant_on', kind: 'bin', cat: 'config', label: 'Instant on'},
    {cmd: 'Highaltitude', prop: 'high_altitude', kind: 'bin', cat: 'config', label: 'High altitude mode'},
    // Service
    {cmd: 'RGain', prop: 'red_gain', kind: 'num', cat: 'config', label: 'Red gain'},
    {cmd: 'GGain', prop: 'green_gain', kind: 'num', cat: 'config', label: 'Green gain'},
    {cmd: 'BGain', prop: 'blue_gain', kind: 'num', cat: 'config', label: 'Blue gain'},
    {cmd: 'ROffset', prop: 'red_offset', kind: 'num', cat: 'config', label: 'Red offset'},
    {cmd: 'GOffset', prop: 'green_offset', kind: 'num', cat: 'config', label: 'Green offset'},
    {cmd: 'BOffset', prop: 'blue_offset', kind: 'num', cat: 'config', label: 'Blue offset'},
    {cmd: 'primcr', prop: 'primary_color', kind: 'num', noStep: true, cat: 'config', label: 'Primary color'},
    {cmd: 'hue', prop: 'hue', kind: 'num', cat: 'config', label: 'Hue'},
    {cmd: 'saturation', prop: 'saturation', kind: 'num', cat: 'config', label: 'Saturation'},
    {cmd: 'gain', prop: 'gain', kind: 'num', cat: 'config', label: 'Gain'},
    {cmd: 'fan1', prop: 'fan1', kind: 'ro', type: 'text', cat: 'diagnostic', label: 'Fan 1'},
    {cmd: 'fan2', prop: 'fan2', kind: 'ro', type: 'text', cat: 'diagnostic', label: 'Fan 2'},
    {cmd: 'fan3', prop: 'fan3', kind: 'ro', type: 'text', cat: 'diagnostic', label: 'Fan 3'},
    {cmd: 'tmp1', prop: 'temperature_1', kind: 'ro', type: 'text', cat: 'diagnostic', label: 'Temperature 1'},
    {cmd: 'led', prop: 'led_status', kind: 'ro', type: 'text', cat: 'diagnostic', label: 'LED status'},
];

// Stateless keys: navigation, +/- steps and vkeystone (+/-), sent as-is.
const KEYS = {
    up: 'up', down: 'down', left: 'left', right: 'right', enter: 'enter', back: 'back',
    'vkeystone+': 'vkeystone=+', 'vkeystone-': 'vkeystone=-',
};
for (const d of DEFS) {
    if (d.kind === 'num' && !d.noStep) {
        KEYS[`${d.cmd}+`] = `${d.cmd}=+`;
        KEYS[`${d.cmd}-`] = `${d.cmd}=-`;
    }
}
const ERROR_ACTIONS = {enable: 'error=enable', report: 'error=report'};

const BY_PROP = Object.fromEntries(DEFS.map((d) => [d.prop, d]));
const BY_CMD = Object.fromEntries(DEFS.map((d) => [d.cmd.toLowerCase(), d]));

// State polled periodically while the projector is on; in standby only pow answers.
// No vol=?: the query shows the volume window on screen. The volume is read back after each volume command.
const POLL_ON = ['pow', 'sour', 'mute', 'appmod', 'blank', 'menu', 'lampm', 'ltim'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One transaction at a time per device (the firmware only keeps the last response).
const locks = new Map();
function withLock(key, fn) {
    const prev = locks.get(key) || Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    locks.set(key, next.catch(() => {}));
    return next;
}

function parseLine(line) {
    // "*POW=ON#" -> {pow: 'ON'}; also returns projector error messages
    const s = String(line || '').trim();
    if (!s) return {};
    const result = {last_response: s};
    const m = /^\*\s*([A-Za-z0-9]+)\s*=\s*([^#]*)#?$/.exec(s);
    // Ignore query echoes (?) and step acknowledgements (+/-).
    if (!m || m[2].includes('?') || ['+', '-'].includes(m[2].trim())) return result;
    const def = BY_CMD[m[1].toLowerCase()];
    const raw = m[2].trim();
    if (def) {
        if (def.kind === 'bin') {
            result[def.prop] = raw.toUpperCase() === 'ON' ? 'ON' : 'OFF';
        } else if (def.kind === 'enum') {
            result[def.prop] = def.values.find((v) => v.toLowerCase() === raw.toLowerCase()) ?? raw;
        } else if (def.kind === 'num' || (def.kind === 'ro' && def.type === 'num')) {
            const n = Number(raw);
            result[def.prop] = Number.isFinite(n) ? n : raw;
        } else {
            result[def.prop] = raw;
        }
    } else if (m[1].toLowerCase() === 'error') {
        result.error_report = raw;
    }
    return result;
}

async function exchange(endpoint, command, waitMs = 700) {
    const cmd = `*${command}#`;
    await endpoint.write(CLUSTER, {[ATTR_CMD]: {value: cmd, type: ZCL_CHAR_STR}}, {disableDefaultResponse: true});
    await sleep(waitMs);
    const r = await endpoint.read(CLUSTER, [ATTR_RESP]);
    const line = r?.[ATTR_RESP] ?? r?.[String(ATTR_RESP)] ?? '';
    const parsed = parseLine(line);
    // Only keep the response that matches the command sent.
    const key = command.split('=')[0].toLowerCase();
    const def = BY_CMD[key];
    if (def && !(def.prop in parsed)) return {last_response: parsed.last_response ?? ''};
    return parsed;
}

function formatValue(def, value) {
    if (def.kind === 'bin') return String(value).toUpperCase() === 'ON' || value === true ? 'on' : 'off';
    if (def.kind === 'enum') {
        const v = def.values.find((x) => x.toLowerCase() === String(value).toLowerCase());
        if (!v) throw new Error(`Invalid value for ${def.prop}: ${value}`);
        return def.cmd === 'pp' || def.cmd === 'asp' ? v : v.toLowerCase();
    }
    if (def.kind === 'num') return String(Math.round(Number(value)));
    throw new Error(`${def.prop} is read-only`);
}

const fzBenq = {
    cluster: String(CLUSTER),
    type: ['attributeReport', 'readResponse'],
    convert: (model, msg) => {
        const line = msg.data?.[ATTR_RESP] ?? msg.data?.[String(ATTR_RESP)];
        return line === undefined ? undefined : parseLine(line);
    },
};

const tzBenq = {
    key: [...DEFS.map((d) => d.prop), 'key', 'error'],
    convertSet: async (entity, key, value, meta) => {
        const ep = meta.device?.getEndpoint(ENDPOINT) ?? entity;
        return withLock(meta.device?.ieeeAddr ?? 'benq', async () => {
            let command;
            if (key === 'key') {
                command = KEYS[value];
                if (!command) throw new Error(`Unknown key: ${value}`);
            } else if (key === 'error') {
                command = ERROR_ACTIONS[value];
                if (!command) throw new Error(`Unknown action: ${value}`);
            } else {
                const def = BY_PROP[key];
                command = `${def.cmd}=${formatValue(def, value)}`;
            }
            const state = await exchange(ep, command, key === 'power' ? 1500 : 700);
            // After a +/- step: read the value back for accurate state.
            if (key === 'key' && /[+-]$/.test(value) && !value.startsWith('vkeystone')) {
                const cmd = value.slice(0, -1);
                Object.assign(state, await exchange(ep, `${cmd}=?`));
            }
            return {state};
        });
    },
    convertGet: async (entity, key, meta) => {
        const ep = meta.device?.getEndpoint(ENDPOINT) ?? entity;
        const def = BY_PROP[key];
        if (!def) return;
        await withLock(meta.device?.ieeeAddr ?? 'benq', () => exchange(ep, `${def.cmd}=?`));
    },
};

function buildExposes() {
    const list = [];
    for (const d of DEFS) {
        let x;
        if (d.kind === 'bin') {
            x = e.binary(d.prop, ea.ALL, 'ON', 'OFF');
        } else if (d.kind === 'enum') {
            x = e.enum(d.prop, ea.ALL, d.values);
        } else if (d.kind === 'num') {
            x = e.numeric(d.prop, ea.ALL);
            if (d.min !== undefined) x = x.withValueMin(d.min);
            if (d.max !== undefined) x = x.withValueMax(d.max);
        } else if (d.type === 'num') {
            x = e.numeric(d.prop, ea.STATE_GET);
            if (d.unit) x = x.withUnit(d.unit);
        } else {
            x = e.text(d.prop, ea.STATE_GET);
        }
        x = x.withLabel(d.label).withDescription(d.desc ?? `BenQ command *${d.cmd}`);
        if (d.cat) x = x.withCategory(d.cat);
        list.push(x);
    }
    list.push(e.enum('key', ea.SET, Object.keys(KEYS)).withLabel('Key').withDescription('Navigation and +/- steps (up, down, left, right, enter, back, vol+, ...)'));
    list.push(e.enum('error', ea.SET, Object.keys(ERROR_ACTIONS)).withLabel('Errors (service)').withDescription('Commands *error=enable# / *error=report#').withCategory('config'));
    list.push(e.text('error_report', ea.STATE).withLabel('Error report').withCategory('diagnostic'));
    list.push(e.text('last_response', ea.STATE).withLabel('Last response').withDescription('Last line received from the projector').withCategory('diagnostic'));
    return list;
}

// Periodic state polling (state feedback in Home Assistant).
// Global registry: reloading the converter stops the timers of the previous version.
const REG = (globalThis.__benqRs232Bridge ??= {timers: new Map()});
for (const t of REG.timers.values()) clearInterval(t);
REG.timers.clear();
const timers = REG.timers;
async function poll(device) {
    const ep = device.getEndpoint(ENDPOINT);
    if (!ep) return;
    await withLock(device.ieeeAddr, async () => {
        const pow = await exchange(ep, 'pow=?');
        if (pow.power !== 'ON') return;
        for (const c of POLL_ON.slice(1)) await exchange(ep, `${c}=?`);
    });
}

function startPolling(device) {
    if (!device || timers.has(device.ieeeAddr)) return;
    const t = setInterval(() => poll(device).catch(() => {}), POLL_INTERVAL_MS);
    timers.set(device.ieeeAddr, t);
    setTimeout(() => poll(device).catch(() => {}), 5000);
}
function stopPolling(device) {
    const t = device && timers.get(device.ieeeAddr);
    if (t) clearInterval(t);
    if (device) timers.delete(device.ieeeAddr);
}

export default {
    zigbeeModel: ['BenQ-RS232-Bridge'],
    model: 'BenQ-RS232-Bridge',
    vendor: 'DIY',
    description: 'RS232 Zigbee bridge for BenQ MH560C projector',
    fromZigbee: [fzBenq],
    toZigbee: [tzBenq],
    exposes: buildExposes(),
    // Supports both onEvent signatures (Z2M 1.x and 2.x).
    onEvent: async (...args) => {
        let type;
        let device;
        if (args.length === 1 && typeof args[0] === 'object') {
            type = args[0].type;
            device = args[0].data?.device;
        } else {
            type = args[0];
            device = args[2];
        }
        if (type === 'stop') stopPolling(device);
        else if (device) startPolling(device);
    },
};
