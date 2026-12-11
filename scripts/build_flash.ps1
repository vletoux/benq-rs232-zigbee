# Builds and flashes a sketch on the XIAO ESP32-C6 with arduino-cli.
#   .\scripts\build_flash.ps1 -Port COM6
#   .\scripts\build_flash.ps1 -Port COM6 -Sketch benq_diag
# The diagnostic uses the same board options, so the Zigbee pairing (NVS) is kept.
param(
    [Parameter(Mandatory = $true)][string]$Port,
    [string]$Sketch = 'benq_zigbee',
    [string]$ArduinoCli = 'arduino-cli'
)
$ErrorActionPreference = 'Stop'
$fqbn = 'esp32:esp32:XIAO_ESP32C6:CDCOnBoot=cdc,ZigbeeMode=zczr,PartitionScheme=zigbee_zczr'
$path = Join-Path $PSScriptRoot "..\firmware\$Sketch"
& $ArduinoCli compile --fqbn $fqbn $path
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $ArduinoCli upload --fqbn $fqbn -p $Port $path
exit $LASTEXITCODE
