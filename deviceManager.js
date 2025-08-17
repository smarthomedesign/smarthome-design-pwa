// Smart Home Design Device Manager
class DeviceManager {
    constructor() {
        this.deviceHandlers = new Map();
        this.setupDeviceHandlers();
    }

    setupDeviceHandlers() {
        // Register device type handlers for ESPHome devices
        this.deviceHandlers.set('aquarium', new AquariumHandler());
        this.deviceHandlers.set('pet-feeder', new PetFeederHandler());
        this.deviceHandlers.set('toilet', new ToiletHandler());
        this.deviceHandlers.set('water-valve', new WaterValveHandler());
        this.deviceHandlers.set('camera', new CameraHandler());
        this.deviceHandlers.set('sensor', new SensorHandler());
        this.deviceHandlers.set('webled', new WebLedHandler());
    }

    async getDeviceControls(device) {
        console.log('DeviceManager.getDeviceControls called with:', device);
        console.log('Available handlers:', Array.from(this.deviceHandlers.keys()));
        
        const handler = this.deviceHandlers.get(device.type);
        console.log('Handler for type', device.type, ':', handler);
        
        if (handler) {
            const controls = await handler.getControls(device);
            console.log('Handler returned controls:', controls);
            return controls;
        }
        
        console.log('Using generic controls');
        return this.getGenericControls(device);
    }

    getGenericControls(device) {
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-info-circle"></i> Device Information</h4>
                    <div class="control-row">
                        <span class="control-label">Type:</span>
                        <span class="control-value">${device.type}</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">IP Address:</span>
                        <span class="control-value">${device.ip}:${device.port}</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Status:</span>
                        <span class="control-value">${device.status}</span>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-cog"></i> Basic Controls</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'restart')">
                            <i class="fas fa-redo"></i> Restart Device
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'status')">
                            <i class="fas fa-info"></i> Get Status
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    async sendCommand(deviceId, command, data = {}) {
        const device = window.app.devices.get(deviceId);
        if (!device) return;

        try {
                    const url = `http://${device.ip}:${device.port}/api/${command}`;

            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${btoa(`${window.app.settings.defaultUsername}:${window.app.settings.defaultPassword}`)}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            if (response.ok) {
                const result = await response.json();
                window.app.showToast(`Command ${command} sent successfully`, 'success');
                return result;
            } else {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error) {
            window.app.showToast(`Failed to send command: ${error.message}`, 'error');
            throw error;
        }
    }

    async sendEspHomeCommand(deviceId, command) {
        const device = window.app.devices.get(deviceId);
        if (!device) {
            console.error('Device not found:', deviceId);
            window.app.showToast('Device not found', 'error');
            return;
        }

        try {
            // Parse command to extract domain, id, and method
            // Format: "domain/id/method" (e.g., "switch/valve_id/turn_on")
            let domain, id, method;
            
            if (command.includes('/')) {
                // Format: "switch/valve_id/turn_on" -> domain="switch", id="valve_id", method="turn_on"
                const parts = command.split('/');
                if (parts.length === 3) {
                    domain = parts[0];
                    id = parts[1];
                    method = parts[2];
                } else {
                    throw new Error(`Invalid command format: ${command}. Expected format: domain/id/method`);
                }
            } else {
                throw new Error(`Invalid command format: ${command}. Expected format: domain/id/method`);
            }

            // Build URL according to ESPHome REST API format: /<domain>/<id>/<method>
            const url = `http://${device.ip}:${device.port}/${domain}/${id}/${method}`;
            console.log(`Sending ESPHome command to: ${url}`);
            console.log('Domain:', domain, 'ID:', id, 'Method:', method);

            const response = await fetch(url, {
                method: 'POST',
                timeout: 5000
            });

            console.log('Response status:', response.status);
            console.log('Response headers:', response.headers);

            if (response.ok) {
                // Some ESPHome commands don't return JSON, so we need to handle both cases
                let result;
                const contentType = response.headers.get('content-type');
                if (contentType && contentType.includes('application/json')) {
                    result = await response.json();
                } else {
                    result = { status: 'success' };
                }
                console.log('ESPHome command successful:', result);
                window.app.showToast(`ESPHome command ${method} sent successfully`, 'success');
                return result;
            } else {
                const errorText = await response.text();
                console.error('ESPHome API error:', response.status, errorText);
                throw new Error(`HTTP ${response.status}: ${errorText}`);
            }
        } catch (error) {
            console.error('ESPHome command failed:', error);
            
            // Provide more specific error messages
            let errorMessage = error.message;
            if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
                errorMessage = `Network error: Cannot connect to device at ${device.ip}:${device.port}. Check if the device is online and the ESPHome web server is enabled.`;
            } else if (error.message.includes('timeout')) {
                errorMessage = `Request timeout: Device at ${device.ip}:${device.port} is not responding.`;
            }
            
            window.app.showToast(`Failed to send ESPHome command: ${errorMessage}`, 'error');
            throw error;
        }
    }

    // Removed Shelly command methods - focusing only on ESPHome devices

    // WebLed specific commands
    async sendWebLedCommand(deviceId, command, data = {}) {
        const device = window.app.devices.get(deviceId);
        if (!device) return;

        try {
            const url = `http://${device.ip}:${device.port}/json/state`;

            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            if (response.ok) {
                const result = await response.json();
                window.app.showToast(`WebLed command ${command} sent successfully`, 'success');
                return result;
            } else {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error) {
            window.app.showToast(`Failed to send WebLed command: ${error.message}`, 'error');
            throw error;
        }
    }

    async updateWebLedBrightness(deviceId) {
        const brightness = document.getElementById('brightnessSlider').value;
        document.getElementById('brightnessValue').textContent = brightness;
        
        await this.sendWebLedCommand(deviceId, 'brightness', {
            bri: parseInt(brightness)
        });
    }

    async updateWebLedColor(deviceId) {
        const color = document.getElementById('colorPicker').value;
        
        // Convert hex to RGB
        const r = parseInt(color.substr(1,2), 16);
        const g = parseInt(color.substr(3,2), 16);
        const b = parseInt(color.substr(5,2), 16);
        
        await this.sendWebLedCommand(deviceId, 'color', {
            seg: [{
                col: [[r, g, b]]
            }]
        });
    }

    async setWebLedTimer(deviceId) {
        const minutes = document.getElementById('timerMinutes').value;
        
        await this.sendWebLedCommand(deviceId, 'timer', {
            time: parseInt(minutes) * 60 // Convert minutes to seconds
        });
    }

    // Debug function to test ESPHome device connectivity
    async testESPHomeConnection(deviceId) {
        const device = window.app.devices.get(deviceId);
        if (!device) {
            console.error('Device not found:', deviceId);
            return false;
        }

        console.log('Testing ESPHome connection for device:', device);

        try {
            // Test basic connectivity by getting a switch status
            // According to ESPHome REST API: GET /switch/<name>
            const testUrl = `http://${device.ip}:${device.port}/switch/valve`;
            console.log('Testing connectivity to:', testUrl);

            const response = await fetch(testUrl, {
                method: 'GET',
                timeout: 3000
            });

            if (response.ok) {
                const data = await response.json();
                console.log('ESPHome switch status:', data);
                window.app.showToast('ESPHome device is accessible', 'success');
                return true;
            } else {
                console.error('ESPHome device responded with error:', response.status);
                window.app.showToast(`ESPHome device error: ${response.status}`, 'error');
                return false;
            }
        } catch (error) {
            console.error('ESPHome connectivity test failed:', error);
            window.app.showToast(`Cannot connect to ESPHome device: ${error.message}`, 'error');
            return false;
        }
    }
}

// Base Device Handler
class BaseDeviceHandler {
    async getControls(device) {
        return this.getGenericControls(device);
    }

    getGenericControls(device) {
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-info-circle"></i> Device Information</h4>
                    <div class="control-row">
                        <span class="control-label">Type:</span>
                        <span class="control-value">${device.type}</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">IP Address:</span>
                        <span class="control-value">${device.ip}:${device.port}</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Status:</span>
                        <span class="control-value">${device.status}</span>
                    </div>
                </div>
            </div>
        `;
    }
}

// Aquarium Controller Handler
class AquariumHandler extends BaseDeviceHandler {
    async getControls(device) {
        const status = await this.getDeviceStatus(device);
        
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-fish"></i> Aquarium Status</h4>
                    <div class="control-row">
                        <span class="control-label">Temperature:</span>
                        <span class="control-value">${status.temperature || 'N/A'}°C</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">pH Level:</span>
                        <span class="control-value">${status.ph || 'N/A'}</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">CO2 Level:</span>
                        <span class="control-value">${status.co2 || 'N/A'} ppm</span>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-tint"></i> Liquid Dosing</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'dose_liquid', {liquid: 1})">
                            <i class="fas fa-tint"></i> Dose CO2 Liquid
                        </button>
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'dose_liquid', {liquid: 2})">
                            <i class="fas fa-tint"></i> Dose MasterLine 1
                        </button>
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'dose_liquid', {liquid: 3})">
                            <i class="fas fa-tint"></i> Dose MasterLine 2
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-lightbulb"></i> Lighting Control</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-success" onclick="deviceManager.sendCommand('${device.id}', 'light_on')">
                            <i class="fas fa-lightbulb"></i> Turn On Lights
                        </button>
                        <button class="btn btn-warning" onclick="deviceManager.sendCommand('${device.id}', 'light_off')">
                            <i class="fas fa-lightbulb"></i> Turn Off Lights
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-cog"></i> System Controls</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'restart')">
                            <i class="fas fa-redo"></i> Restart Device
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'reset_dosing')">
                            <i class="fas fa-undo"></i> Reset Dosing Counters
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    async getDeviceStatus(device) {
        try {
            const response = await fetch(`http://${device.ip}:${device.port}/api/status`, {
                headers: {
                    'Authorization': `Basic ${btoa(`${window.app.settings.defaultUsername}:${window.app.settings.defaultPassword}`)}`
                }
            });
            return await response.json();
        } catch (error) {
            return {};
        }
    }
}

// Pet Feeder Handler
class PetFeederHandler extends BaseDeviceHandler {
    async getControls(device) {
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-paw"></i> Pet Feeder Control</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'feed_now')">
                            <i class="fas fa-utensils"></i> Feed Now
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'feed_small')">
                            <i class="fas fa-utensils"></i> Small Portion
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'feed_medium')">
                            <i class="fas fa-utensils"></i> Medium Portion
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'feed_large')">
                            <i class="fas fa-utensils"></i> Large Portion
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-clock"></i> Schedule Settings</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <div class="form-group">
                            <label>Feeding Time:</label>
                            <input type="time" id="feedingTime" value="08:00">
                        </div>
                        <div class="form-group">
                            <label>Portion Size (g):</label>
                            <input type="number" id="portionSize" value="50" min="10" max="200">
                        </div>
                        <button class="btn btn-primary" onclick="deviceManager.updateSchedule('${device.id}')">
                            <i class="fas fa-save"></i> Update Schedule
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-info-circle"></i> Feeder Status</h4>
                    <div class="control-row">
                        <span class="control-label">Last Fed:</span>
                        <span class="control-value" id="lastFed">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Food Level:</span>
                        <span class="control-value" id="foodLevel">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Next Feeding:</span>
                        <span class="control-value" id="nextFeeding">Loading...</span>
                    </div>
                </div>
            </div>
        `;
    }

    async updateSchedule(deviceId) {
        const time = document.getElementById('feedingTime').value;
        const portion = document.getElementById('portionSize').value;
        
        await deviceManager.sendCommand(deviceId, 'update_schedule', {
            time: time,
            portion: parseInt(portion)
        });
    }
}

// Toilet Flush Handler
class ToiletHandler extends BaseDeviceHandler {
    async getControls(device) {
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-toilet"></i> Toilet Flush Control</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'flush_short')">
                            <i class="fas fa-toilet"></i> Short Flush
                        </button>
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'flush_long')">
                            <i class="fas fa-toilet"></i> Long Flush
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'flush_custom')">
                            <i class="fas fa-toilet"></i> Custom Duration
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-cog"></i> Flush Settings</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <div class="form-group">
                            <label>Short Flush Duration (ms):</label>
                            <input type="number" id="shortFlush" value="1000" min="500" max="5000">
                        </div>
                        <div class="form-group">
                            <label>Long Flush Duration (ms):</label>
                            <input type="number" id="longFlush" value="3000" min="1000" max="10000">
                        </div>
                        <button class="btn btn-primary" onclick="deviceManager.updateFlushSettings('${device.id}')">
                            <i class="fas fa-save"></i> Save Settings
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-chart-bar"></i> Usage Statistics</h4>
                    <div class="control-row">
                        <span class="control-label">Today's Flushes:</span>
                        <span class="control-value" id="todayFlushes">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Water Used Today:</span>
                        <span class="control-value" id="waterUsed">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Last Flush:</span>
                        <span class="control-value" id="lastFlush">Loading...</span>
                    </div>
                </div>
            </div>
        `;
    }

    async updateFlushSettings(deviceId) {
        const shortFlush = document.getElementById('shortFlush').value;
        const longFlush = document.getElementById('longFlush').value;
        
        await deviceManager.sendCommand(deviceId, 'update_flush_settings', {
            short_duration: parseInt(shortFlush),
            long_duration: parseInt(longFlush)
        });
    }
}

// Water Valve Handler
class WaterValveHandler extends BaseDeviceHandler {
    async getControls(device) {
        // Update status when controls are loaded
        setTimeout(() => this.updateStatus(device.id), 1000);
        
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-tint"></i> Water Valve Control</h4>
                                         <div style="display: grid; gap: 0.5rem;">
                         <button class="btn btn-success" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'switch/valve/turn_on')">
                             <i class="fas fa-faucet"></i> Open Valve
                         </button>
                         <button class="btn btn-danger" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'switch/valve/turn_off')">
                             <i class="fas fa-faucet"></i> Close Valve
                         </button>
                         <button class="btn btn-secondary" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'switch/valve/toggle')">
                             <i class="fas fa-exchange-alt"></i> Toggle Valve
                         </button>
                     </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-clock"></i> Timed Control</h4>
                                         <div style="display: grid; gap: 0.5rem;">
                         <button class="btn btn-primary" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'script/timed_ro_water/execute')">
                             <i class="fas fa-clock"></i> 30 Second Timer
                         </button>
                         <button class="btn btn-secondary" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'script/start_ro_water/execute')">
                             <i class="fas fa-play"></i> Start Water
                         </button>
                         <button class="btn btn-warning" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'script/stop_ro_water/execute')">
                             <i class="fas fa-stop"></i> Stop Water
                         </button>
                     </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-cog"></i> Mode Control</h4>
                                         <div style="display: grid; gap: 0.5rem;">
                         <button class="btn btn-info" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'switch/auto_water/turn_on')">
                             <i class="fas fa-calendar"></i> Enable Auto Water
                         </button>
                         <button class="btn btn-secondary" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'switch/auto_water/turn_off')">
                             <i class="fas fa-calendar-times"></i> Disable Auto Water
                         </button>
                         <button class="btn btn-primary" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'switch/manual_water/turn_on')">
                             <i class="fas fa-hand-paper"></i> Manual Water On
                         </button>
                         <button class="btn btn-warning" onclick="deviceManager.sendEspHomeCommand('${device.id}', 'switch/manual_water/turn_off')">
                             <i class="fas fa-hand-paper"></i> Manual Water Off
                         </button>
                     </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-info-circle"></i> Device Status</h4>
                    <div class="control-row">
                        <span class="control-label">Valve State:</span>
                        <span class="control-value" id="valveState">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Water Level:</span>
                        <span class="control-value" id="waterLevel">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Auto Water:</span>
                        <span class="control-value" id="autoWater">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Manual Water:</span>
                        <span class="control-value" id="manualWater">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">WiFi Signal:</span>
                        <span class="control-value" id="wifiSignal">Loading...</span>
                    </div>
                                         <div style="margin-top: 1rem;">
                         <button class="btn btn-secondary" onclick="deviceManager.updateStatus('${device.id}')">
                             <i class="fas fa-sync-alt"></i> Refresh Status
                         </button>
                         <button class="btn btn-info" onclick="deviceManager.testESPHomeConnection('${device.id}')">
                             <i class="fas fa-wifi"></i> Test Connection
                         </button>
                     </div>
                </div>
            </div>
        `;
    }

    async updateStatus(deviceId) {
        const device = window.app.devices.get(deviceId);
        if (!device) return;

        try {
            // Get WiFi signal from ESPHome sensor endpoint
            const wifiUrl = `http://${device.ip}:${device.port}/sensor/ro_valve_wifi`;
            console.log('Fetching WiFi signal from:', wifiUrl);

            const wifiResponse = await fetch(wifiUrl, {
                method: 'GET',
                timeout: 3000
            });

            // Get valve status
            const valveUrl = `http://${device.ip}:${device.port}/switch/valve`;
            console.log('Fetching valve status from:', valveUrl);

            const valveResponse = await fetch(valveUrl, {
                method: 'GET',
                timeout: 3000
            });

            // Get water level sensor status
            const waterLevelUrl = `http://${device.ip}:${device.port}/binary_sensor/water_level`;
            console.log('Fetching water level from:', waterLevelUrl);

            const waterLevelResponse = await fetch(waterLevelUrl, {
                method: 'GET',
                timeout: 3000
            });

            // Update status display
            const valveState = document.getElementById('valveState');
            const waterLevel = document.getElementById('waterLevel');
            const autoWater = document.getElementById('autoWater');
            const manualWater = document.getElementById('manualWater');
            const wifiSignal = document.getElementById('wifiSignal');

            // Update valve state
            if (valveResponse.ok && valveState) {
                try {
                    const valveData = await valveResponse.json();
                    console.log('Valve status data:', valveData);
                    
                    if (valveData.state !== undefined) {
                        // Show the valve state (ON/OFF)
                        valveState.textContent = valveData.state;
                    } else {
                        valveState.textContent = 'Unknown';
                    }
                } catch (e) {
                    console.error('Error parsing valve data:', e);
                    valveState.textContent = 'Online';
                }
            } else if (valveState) {
                valveState.textContent = 'Online';
            }

            // Update WiFi signal
            if (wifiResponse.ok && wifiSignal) {
                try {
                    const wifiData = await wifiResponse.json();
                    console.log('WiFi sensor data:', wifiData);
                    console.log('WiFi signal element found:', wifiSignal);
                    
                    if (wifiData.value !== undefined) {
                        // Use only the value and add % symbol
                        wifiSignal.textContent = `${wifiData.value}%`;
                        console.log('Set WiFi signal to:', `${wifiData.value}%`);
                    } else {
                        wifiSignal.textContent = 'Connected';
                        console.log('Set WiFi signal to: Connected (fallback)');
                    }
                } catch (e) {
                    console.error('Error parsing WiFi data:', e);
                    wifiSignal.textContent = 'Connected';
                }
            } else if (wifiSignal) {
                console.log('WiFi response not ok, setting to Connected');
                wifiSignal.textContent = 'Connected';
            } else {
                console.log('WiFi signal element not found');
            }

            // Update water level
            if (waterLevelResponse.ok && waterLevel) {
                try {
                    const waterLevelData = await waterLevelResponse.json();
                    console.log('Water level data:', waterLevelData);
                    
                                         if (waterLevelData.state !== undefined) {
                         // Convert sensor value to Dry/Wet (corrected values)
                         const waterLevelValue = waterLevelData.state.toLowerCase();
                         if (waterLevelValue === 'on' || waterLevelValue === 'true' || waterLevelValue === '1') {
                             waterLevel.textContent = 'Wet';
                         } else if (waterLevelValue === 'off' || waterLevelValue === 'false' || waterLevelValue === '0') {
                             waterLevel.textContent = 'Dry';
                         } else {
                             waterLevel.textContent = waterLevelData.state;
                         }
                     } else {
                         waterLevel.textContent = 'Unknown';
                     }
                } catch (e) {
                    console.error('Error parsing water level data:', e);
                    waterLevel.textContent = 'Online';
                }
            } else if (waterLevel) {
                waterLevel.textContent = 'Online';
            }

            // Set other status indicators
            if (autoWater) autoWater.textContent = 'Available';
            if (manualWater) manualWater.textContent = 'Available';
                
        } catch (error) {
            console.warn('Failed to update status:', error);
            // Set basic status
            const valveState = document.getElementById('valveState');
            const wifiSignal = document.getElementById('wifiSignal');
            if (valveState) valveState.textContent = 'Device Online';
            if (wifiSignal) wifiSignal.textContent = 'Connected';
        }
    }
}

// Camera Handler
class CameraHandler extends BaseDeviceHandler {
    async getControls(device) {
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-video"></i> Camera Control</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'camera_start')">
                            <i class="fas fa-play"></i> Start Recording
                        </button>
                        <button class="btn btn-warning" onclick="deviceManager.sendCommand('${device.id}', 'camera_stop')">
                            <i class="fas fa-stop"></i> Stop Recording
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'camera_snapshot')">
                            <i class="fas fa-camera"></i> Take Snapshot
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-image"></i> Live Stream</h4>
                    <div style="text-align: center;">
                        <img id="cameraStream" src="http://${device.ip}:${device.port}/stream" 
                             style="width: 100%; max-width: 400px; border-radius: 8px;" 
                             alt="Camera Stream">
                        <p style="margin-top: 0.5rem; color: var(--text-secondary);">
                            Live camera feed from ${device.name}
                        </p>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-cog"></i> Camera Settings</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <div class="form-group">
                            <label>Resolution:</label>
                            <select id="cameraResolution">
                                <option value="640x480">640x480</option>
                                <option value="1280x720">1280x720</option>
                                <option value="1920x1080">1920x1080</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Frame Rate:</label>
                            <select id="cameraFPS">
                                <option value="10">10 FPS</option>
                                <option value="15">15 FPS</option>
                                <option value="30">30 FPS</option>
                            </select>
                        </div>
                        <button class="btn btn-primary" onclick="deviceManager.updateCameraSettings('${device.id}')">
                            <i class="fas fa-save"></i> Update Settings
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    async updateCameraSettings(deviceId) {
        const resolution = document.getElementById('cameraResolution').value;
        const fps = document.getElementById('cameraFPS').value;
        
        await deviceManager.sendCommand(deviceId, 'update_camera_settings', {
            resolution: resolution,
            fps: parseInt(fps)
        });
    }
}

// Sensor Handler
class SensorHandler extends BaseDeviceHandler {
    async getControls(device) {
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-thermometer-half"></i> Sensor Readings</h4>
                    <div class="control-row">
                        <span class="control-label">Temperature:</span>
                        <span class="control-value" id="sensorTemp">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Humidity:</span>
                        <span class="control-value" id="sensorHumidity">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Pressure:</span>
                        <span class="control-value" id="sensorPressure">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Motion Detected:</span>
                        <span class="control-value" id="sensorMotion">Loading...</span>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-chart-line"></i> Data Logging</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="deviceManager.sendCommand('${device.id}', 'start_logging')">
                            <i class="fas fa-play"></i> Start Logging
                        </button>
                        <button class="btn btn-warning" onclick="deviceManager.sendCommand('${device.id}', 'stop_logging')">
                            <i class="fas fa-stop"></i> Stop Logging
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendCommand('${device.id}', 'download_data')">
                            <i class="fas fa-download"></i> Download Data
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-bell"></i> Alerts</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <div class="form-group">
                            <label>Temperature Alert (°C):</label>
                            <input type="number" id="tempAlert" value="25" step="0.1">
                        </div>
                        <div class="form-group">
                            <label>Humidity Alert (%):</label>
                            <input type="number" id="humidityAlert" value="60" min="0" max="100">
                        </div>
                        <button class="btn btn-primary" onclick="deviceManager.updateAlerts('${device.id}')">
                            <i class="fas fa-save"></i> Update Alerts
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    async updateAlerts(deviceId) {
        const tempAlert = document.getElementById('tempAlert').value;
        const humidityAlert = document.getElementById('humidityAlert').value;
        
        await deviceManager.sendCommand(deviceId, 'update_alerts', {
            temperature: parseFloat(tempAlert),
            humidity: parseInt(humidityAlert)
        });
    }
}

// WebLed Handler
class WebLedHandler extends BaseDeviceHandler {
    async getControls(device) {
        return `
            <div class="device-controls">
                <div class="control-group">
                    <h4><i class="fas fa-lightbulb"></i> LED Control</h4>
                    <div class="control-row">
                        <span class="control-label">Status:</span>
                        <span class="control-value" id="ledStatus">Loading...</span>
                    </div>
                    <div class="control-row">
                        <span class="control-label">Brightness:</span>
                        <span class="control-value" id="ledBrightness">Loading...</span>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-toggle-on"></i> Power Control</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-success" onclick="deviceManager.sendWebLedCommand('${device.id}', 'power', {on: true})">
                            <i class="fas fa-power-off"></i> Turn On
                        </button>
                        <button class="btn btn-danger" onclick="deviceManager.sendWebLedCommand('${device.id}', 'power', {on: false})">
                            <i class="fas fa-power-off"></i> Turn Off
                        </button>
                        <button class="btn btn-secondary" onclick="deviceManager.sendWebLedCommand('${device.id}', 'toggle')">
                            <i class="fas fa-toggle-on"></i> Toggle
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-sliders-h"></i> Brightness Control</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <div class="form-group">
                            <label>Brightness Level (0-255):</label>
                            <input type="range" id="brightnessSlider" min="0" max="255" value="128" class="slider">
                            <span id="brightnessValue">128</span>
                        </div>
                        <button class="btn btn-primary" onclick="deviceManager.updateWebLedBrightness('${device.id}')">
                            <i class="fas fa-save"></i> Set Brightness
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-palette"></i> Color Control</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <div class="form-group">
                            <label>Color:</label>
                            <input type="color" id="colorPicker" value="#ffffff" class="color-picker">
                        </div>
                        <button class="btn btn-primary" onclick="deviceManager.updateWebLedColor('${device.id}')">
                            <i class="fas fa-save"></i> Set Color
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-magic"></i> Effects</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="deviceManager.sendWebLedCommand('${device.id}', 'effect', {seg: [{fx: 1}]})">
                            <i class="fas fa-rainbow"></i> Rainbow Effect
                        </button>
                        <button class="btn btn-primary" onclick="deviceManager.sendWebLedCommand('${device.id}', 'effect', {seg: [{fx: 2}]})">
                            <i class="fas fa-wave-square"></i> Fade Effect
                        </button>
                        <button class="btn btn-primary" onclick="deviceManager.sendWebLedCommand('${device.id}', 'effect', {seg: [{fx: 3}]})">
                            <i class="fas fa-eye"></i> Blink Effect
                        </button>
                        <button class="btn btn-warning" onclick="deviceManager.sendWebLedCommand('${device.id}', 'effect', {seg: [{fx: 0}]})">
                            <i class="fas fa-stop"></i> Stop Effect
                        </button>
                    </div>
                </div>
                
                <div class="control-group">
                    <h4><i class="fas fa-clock"></i> Timer</h4>
                    <div style="display: grid; gap: 0.5rem;">
                        <div class="form-group">
                            <label>Timer (minutes):</label>
                            <input type="number" id="timerMinutes" value="30" min="1" max="1440">
                        </div>
                        <button class="btn btn-primary" onclick="deviceManager.setWebLedTimer('${device.id}')">
                            <i class="fas fa-clock"></i> Set Timer
                        </button>
                        <button class="btn btn-warning" onclick="deviceManager.sendWebLedCommand('${device.id}', 'timer', {off: true})">
                            <i class="fas fa-times"></i> Cancel Timer
                        </button>
                    </div>
                </div>
            </div>
        `;
    }
}

// Removed ShellyHandler - focusing only on ESPHome devices

// Initialize device manager
window.deviceManager = new DeviceManager();
