// Smart Home Design PWA - Main Application
class SmartHomeDesignApp {
    constructor() {
        this.devices = new Map();
        this.settings = this.loadSettings();
        this.isScanning = false;
        this.scanTimeout = null;
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setupServiceWorker();
        this.hideLoadingScreen();
        
        if (this.settings.autoScan) {
            this.startDeviceDiscovery();
        }
    }

    setupEventListeners() {
        // Device discovery
        document.getElementById('startDiscovery').addEventListener('click', () => {
            this.startDeviceDiscovery();
        });

        // Settings
        document.getElementById('settingsBtn').addEventListener('click', () => {
            this.showSettings();
        });

        document.getElementById('closeSettings').addEventListener('click', () => {
            this.hideSettings();
        });

        // Device filters
        document.getElementById('deviceTypeFilter').addEventListener('change', (e) => {
            this.filterDevices();
        });

        document.getElementById('statusFilter').addEventListener('change', (e) => {
            this.filterDevices();
        });

        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                this.handleNavigation(e.target.closest('.nav-item').dataset.section);
            });
        });

        // Settings form
        document.getElementById('settingsModal').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveSettings();
        });
    }

    setupServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('sw.js')
                .then(registration => {
                    console.log('Service Worker registered:', registration);
                })
                .catch(error => {
                    console.log('Service Worker registration failed:', error);
                });
        }
    }

    hideLoadingScreen() {
        setTimeout(() => {
            const loadingScreen = document.getElementById('loadingScreen');
            loadingScreen.style.opacity = '0';
            setTimeout(() => {
                loadingScreen.style.display = 'none';
            }, 300);
        }, 1000);
    }

    async startDeviceDiscovery() {
        if (this.isScanning) return;

        this.isScanning = true;
        this.updateDiscoveryStatus('Scanning network for devices...');
        
        const startButton = document.getElementById('startDiscovery');
        startButton.disabled = true;
        startButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Scanning...';

        try {
            // Clear existing devices
            this.devices.clear();
            this.renderDevices();

            // Get network range from settings
            const networkRange = this.settings.networkRange || '192.168.1.0/24';
            const timeout = this.settings.scanTimeout || 60;

            console.log(`Starting device discovery with timeout: ${timeout}s, network: ${networkRange}`);
            
            // Start scanning
            await this.scanNetwork(networkRange, timeout);

            this.showToast(`Found ${this.devices.size} devices`, 'success');
        } catch (error) {
            console.error('Device discovery failed:', error);
            
            // Provide more specific error messages
            let errorMessage = 'Device discovery failed';
            if (error.message.includes('Scan timeout')) {
                errorMessage = `Device discovery timed out after ${this.settings.scanTimeout || 60} seconds. Try increasing the timeout in settings.`;
            }
            
            this.showToast(errorMessage, 'error');
        } finally {
            this.isScanning = false;
            this.updateDiscoveryStatus(`Found ${this.devices.size} devices`);
            
            startButton.disabled = false;
            startButton.innerHTML = '<i class="fas fa-search"></i> Start Discovery';
        }
    }

    async scanNetwork(networkRange, timeout) {
        const baseIP = networkRange.split('/')[0];
        const baseParts = baseIP.split('.');
        const promises = [];

        // Scan common ESP32 ports
        const ports = [80, 8080, 8888];
        
        // Scan fewer IPs to reduce timeout issues - focus on common ranges
        const ipRanges = [
            // Common router/gateway range
            ...Array.from({length: 10}, (_, i) => i + 1),
            // Common device range
            ...Array.from({length: 20}, (_, i) => i + 100),
            // Your specific device IP (if known)
            44
        ];
        
        console.log(`Scanning ${ipRanges.length} IPs with ${ports.length} ports each...`);
        
        for (const i of ipRanges) {
            const ip = `${baseParts[0]}.${baseParts[1]}.${baseParts[2]}.${i}`;
            
            for (const port of ports) {
                promises.push(this.checkDevice(ip, port));
            }
        }

        // Wait for all checks with timeout
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Scan timeout')), timeout * 1000);
        });

        await Promise.race([
            Promise.allSettled(promises),
            timeoutPromise
        ]);
    }

    async checkDevice(ip, port) {
        try {
            // Try to get device info directly
            const deviceInfo = await this.getDeviceInfo(ip, port);
            if (deviceInfo) {
                this.addDevice(deviceInfo);
            }
        } catch (error) {
            // Try alternative approach for devices
            try {
                const url = `http://${ip}:${port}/`;

                const response = await fetch(url, {
                    method: 'GET',
                    timeout: 3000 // Increased from 2000 to 3000ms
                });

                // If we get here, device exists but might not have proper API
                const deviceInfo = this.createBasicDeviceInfo(ip, port);
                this.addDevice(deviceInfo);
            } catch (error2) {
                // Device not found or not responding
            }
        }
    }

    async getDeviceInfo(ip, port) {
        try {
            // Focus on ESPHome devices with web REST API
            const esphomeInfo = await this.tryESPHomeEndpoints(ip, port);
            if (esphomeInfo) return esphomeInfo;

            // Try other endpoints as fallback
            return await this.tryAlternativeEndpoints(ip, port);
        } catch (error) {
            console.warn(`Failed to get device info for ${ip}:${port}:`, error);
            return null;
        }
    }

    async tryESPHomeEndpoints(ip, port) {
        // Check for ESPHome REST API endpoints
        // According to ESPHome documentation, test individual component endpoints
        const esphomeEndpoints = [
            '/switch/valve_id',  // Test water valve switch
            '/binary_sensor/water_level_id',  // Test water level sensor
            '/sensor/ro_valve_wifi'  // Test WiFi signal sensor
        ];

        for (const endpoint of esphomeEndpoints) {
            try {
                const url = `http://${ip}:${port}${endpoint}`;
                console.log(`Testing ESPHome endpoint: ${url}`);
                
                const response = await fetch(url, {
                    method: 'GET',
                    timeout: 3000
                });

                if (response.ok) {
                    const data = await response.json();
                    console.log(`ESPHome endpoint ${endpoint} response:`, data);
                    
                    // Verify this is an ESPHome device by checking the response format
                    if (data && typeof data === 'object' && data.id) {
                        console.log(`Found ESPHome device at ${ip}:${port} via ${endpoint}`);
                        const deviceInfo = this.parseESPHomeComponent(data, ip, port);
                        if (deviceInfo) {
                            deviceInfo.platform = 'esphome';
                            return deviceInfo;
                        }
                    }
                }
            } catch (error) {
                console.log(`ESPHome endpoint ${endpoint} failed:`, error.message);
                continue;
            }
        }

        // Try to check if it's an ESPHome device by checking the main page
        try {
            const response = await fetch(`http://${ip}:${port}/`, {
                method: 'GET',
                timeout: 3000
            });

            if (response.ok) {
                const text = await response.text();
                
                // Check if this is an ESPHome web interface
                if (text.includes('esphome') || text.includes('ESPHome') || 
                    text.includes('esphome.local') || text.includes('esphome_version') ||
                    text.includes('ESPHome Web Server')) {
                    
                    console.log(`Found ESPHome web interface at ${ip}:${port}`);
                    const deviceInfo = this.parseDeviceInfo(text, ip, port);
                    if (deviceInfo) {
                        deviceInfo.platform = 'esphome';
                        return deviceInfo;
                    }
                }
            }
        } catch (error) {
            console.log(`ESPHome main page check failed:`, error.message);
        }

        return null;
    }

    parseESPHomeComponent(component, ip, port) {
        // Parse ESPHome component response to extract device info
        if (!component || typeof component !== 'object') return null;

        let deviceName = `ESPHome Device ${ip}`;
        let deviceType = 'unknown';

        // Determine device type based on component ID
        const componentId = component.id || '';
        
        if (componentId.includes('valve') || componentId.includes('water')) {
            deviceType = 'water-valve';
            deviceName = 'SHD RO Water Valve';
        } else if (componentId.includes('aquarium')) {
            deviceType = 'aquarium';
        } else if (componentId.includes('feeder')) {
            deviceType = 'pet-feeder';
        } else if (componentId.includes('toilet')) {
            deviceType = 'toilet';
        } else if (componentId.includes('camera')) {
            deviceType = 'camera';
        } else if (componentId.includes('sensor')) {
            deviceType = 'sensor';
        } else if (componentId.includes('led') || componentId.includes('light')) {
            deviceType = 'webled';
        }

        return {
            id: `${ip}:${port}`,
            name: deviceName,
            type: deviceType,
            ip: ip,
            port: port,
            status: 'online',
            lastSeen: new Date(),
            data: component,
            platform: 'esphome'
        };
    }

    // Removed Shelly endpoint detection - focusing only on ESPHome devices

    async tryAlternativeEndpoints(ip, port) {
        // Only try ESPHome-specific endpoints as fallback
        const esphomeEndpoints = [
            '/api/entities',  // ESPHome entities endpoint
            '/api/status'
        ];

        for (const endpoint of esphomeEndpoints) {
            try {
                const url = `http://${ip}:${port}${endpoint}`;

                const response = await fetch(url, {
                    method: 'GET',
                    headers: {
                        'Authorization': `Basic ${btoa(`${this.settings.defaultUsername}:${this.settings.defaultPassword}`)}`
                    },
                    timeout: 2000
                });

                if (response.ok) {
                    const text = await response.text();
                    
                    if (endpoint === '/api/entities') {
                        // Try to parse as ESPHome API response
                        const apiInfo = this.getDeviceInfoFromApi(text, ip, port);
                        if (apiInfo) {
                            return apiInfo;
                        }
                    }
                    
                    // Try to extract device info from HTML or JSON
                    const deviceInfo = this.parseDeviceInfo(text, ip, port);
                    if (deviceInfo) {
                        return deviceInfo;
                    }
                }
            } catch (error) {
                continue;
            }
        }
        
        return null;
    }

    parseDeviceInfo(content, ip, port) {
        // Try to extract device name from HTML title
        const titleMatch = content.match(/<title[^>]*>([^<]+)<\/title>/i);
        let name = titleMatch ? titleMatch[1].trim() : `Device ${ip}`;

        // Try to detect device type from content
        let type = this.detectDeviceTypeFromContent(content);

        // Check if this is an ESPHome device
        if (content.includes('esphome') || content.includes('ESPHome') || content.includes('esphome.local')) {
            // Try to extract device name from ESPHome page
            const esphomeNameMatch = content.match(/<h1[^>]*>([^<]+)<\/h1>/i);
            if (esphomeNameMatch) {
                name = esphomeNameMatch[1].trim();
            }
            
            // Check for specific device names and types
            const lowerContent = content.toLowerCase();
            const lowerName = name.toLowerCase();
            
            // Specific device name checks
            if (lowerName.includes('shd-ro-water-valve') || lowerName.includes('ro water valve') || lowerName.includes('water valve')) {
                type = 'water-valve';
                name = 'SHD RO Water Valve';
            } else if (lowerName.includes('aquarium')) {
                type = 'aquarium';
            } else if (lowerName.includes('pet') || lowerName.includes('feeder')) {
                type = 'pet-feeder';
            } else if (lowerName.includes('toilet')) {
                type = 'toilet';
            } else if (lowerName.includes('camera')) {
                type = 'camera';
            } else if (lowerName.includes('sensor')) {
                type = 'sensor';
            } else if (lowerName.includes('led') || lowerName.includes('light')) {
                type = 'webled';
            }
            
            // If still unknown, check content for keywords
            if (type === 'unknown') {
                if (lowerContent.includes('water') || lowerContent.includes('valve') || lowerContent.includes('moisture') || 
                    lowerContent.includes('ro water') || lowerContent.includes('water level')) {
                    type = 'water-valve';
                } else if (lowerContent.includes('aquarium')) {
                    type = 'aquarium';
                } else if (lowerContent.includes('pet') || lowerContent.includes('feeder')) {
                    type = 'pet-feeder';
                } else if (lowerContent.includes('toilet')) {
                    type = 'toilet';
                } else if (lowerContent.includes('camera')) {
                    type = 'camera';
                } else if (lowerContent.includes('sensor')) {
                    type = 'sensor';
                } else if (lowerContent.includes('led') || lowerContent.includes('light')) {
                    type = 'webled';
                }
            }
            
            // If still unknown but it's an ESPHome device, try to get more info
            if (type === 'unknown') {
                // Check for specific ESPHome entities that indicate device type
                if (lowerContent.includes('valve_id') || lowerContent.includes('water_level_id') || 
                    lowerContent.includes('auto_water_id') || lowerContent.includes('manual_id')) {
                    type = 'water-valve';
                    name = 'SHD RO Water Valve';
                }
            }
        }

        return {
            id: `${ip}:${port}`,
            name: name,
            type: type,
            ip: ip,
            port: port,
            status: 'online',
            lastSeen: new Date(),
            data: { content: content.substring(0, 500) }
        };
    }

    async getDeviceInfoFromApi(jsonContent, ip, port) {
        try {
            const entities = JSON.parse(jsonContent);
            let name = `Device ${ip}`;
            let type = 'unknown';

            // Look for device name entity
            const deviceNameEntity = entities.find(e => e.id === 'device_name_id');
            if (deviceNameEntity && deviceNameEntity.state) {
                name = deviceNameEntity.state;
            }

            // Look for device type entity
            const deviceTypeEntity = entities.find(e => e.id === 'device_type_id');
            if (deviceTypeEntity && deviceTypeEntity.state) {
                type = deviceTypeEntity.state;
            }

            // Specific check for water valve entities
            if (entities.some(e => e.id === 'valve_id' || e.id === 'timed_ro_water' || e.id === 'auto_water_id' || e.id === 'manual_id')) {
                type = 'water-valve';
                name = 'SHD RO Water Valve';
            }

            return {
                id: `${ip}:${port}`,
                name: name,
                type: type,
                ip: ip,
                port: port,
                status: 'online',
                lastSeen: new Date(),
                data: { entities: entities }
            };
        } catch (error) {
            console.warn('Failed to parse ESPHome API info:', error);
            return null;
        }
    }

    createBasicDeviceInfo(ip, port) {
        return {
            id: `${ip}:${port}`,
            name: `Device ${ip}`,
            type: 'unknown',
            ip: ip,
            port: port,
            status: 'online',
            lastSeen: new Date(),
            data: { basic: true }
        };
    }

    detectDeviceType(deviceData) {
        const name = deviceData.name?.toLowerCase() || '';
        const project = deviceData.project?.name?.toLowerCase() || '';

        if (name.includes('aquarium') || project.includes('aquarium')) return 'aquarium';
        if (name.includes('pet') || name.includes('feeder')) return 'pet-feeder';
        if (name.includes('toilet') || name.includes('flush')) return 'toilet';
        if (name.includes('water') || name.includes('valve')) return 'water-valve';
        if (name.includes('camera') || name.includes('cam')) return 'camera';
        if (name.includes('presence') || name.includes('sensor')) return 'sensor';
        if (name.includes('webled') || name.includes('led') || name.includes('light')) return 'webled';
        
        return 'unknown';
    }

    detectDeviceTypeFromContent(content) {
        const lowerContent = content.toLowerCase();
        
        if (lowerContent.includes('aquarium')) return 'aquarium';
        if (lowerContent.includes('pet') || lowerContent.includes('feeder')) return 'pet-feeder';
        if (lowerContent.includes('toilet') || lowerContent.includes('flush')) return 'toilet';
        if (lowerContent.includes('water') || lowerContent.includes('valve')) return 'water-valve';
        if (lowerContent.includes('camera') || lowerContent.includes('cam')) return 'camera';
        if (lowerContent.includes('presence') || lowerContent.includes('sensor')) return 'sensor';
        if (lowerContent.includes('webled') || lowerContent.includes('led') || lowerContent.includes('light')) return 'webled';
        
        return 'unknown';
    }

    addDevice(deviceInfo) {
        this.devices.set(deviceInfo.id, deviceInfo);
        this.renderDevices();
    }

    renderDevices() {
        const container = document.getElementById('devicesContainer');
        container.innerHTML = '';

        if (this.devices.size === 0) {
            container.innerHTML = `
                <div class="text-center" style="grid-column: 1 / -1; padding: 2rem;">
                    <i class="fas fa-microchip" style="font-size: 3rem; color: var(--text-secondary); margin-bottom: 1rem;"></i>
                    <h3>No devices found</h3>
                    <p>Click "Start Discovery" to scan for Smart Home Design devices on your network.</p>
                </div>
            `;
            return;
        }

        this.devices.forEach(device => {
            const deviceCard = this.createDeviceCard(device);
            container.appendChild(deviceCard);
        });
    }

    createDeviceCard(device) {
        const card = document.createElement('div');
        card.className = `device-card ${device.status}`;
        card.dataset.deviceId = device.id;

        const icon = this.getDeviceIcon(device.type);
        const statusClass = device.status === 'online' ? 'online' : 'offline';

        card.innerHTML = `
            <div class="device-header">
                <div class="device-info">
                    <h3>${device.name}</h3>
                    <div class="device-type">${device.type.replace('-', ' ')}</div>
                </div>
                <div class="device-status ${statusClass}">
                    <i class="fas fa-circle"></i>
                    ${device.status}
                </div>
            </div>
            <div class="device-details">
                <div class="detail-item">
                    <div class="detail-label">IP Address</div>
                    <div class="detail-value">${device.ip}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Last Seen</div>
                    <div class="detail-value">${this.formatTime(device.lastSeen)}</div>
                </div>
            </div>
            <div class="device-actions">
                <button class="btn btn-primary" onclick="app.openDevice('${device.id}')">
                    <i class="fas fa-cog"></i>
                    Control
                </button>
                <button class="btn btn-secondary" onclick="app.refreshDevice('${device.id}')">
                    <i class="fas fa-sync-alt"></i>
                    Refresh
                </button>
                ${device.type === 'unknown' ? `
                <button class="btn btn-warning" onclick="app.setDeviceType('${device.id}', 'water-valve')">
                    <i class="fas fa-tint"></i>
                    Set as Water Valve
                </button>
                ` : ''}
            </div>
        `;

        return card;
    }

    getDeviceIcon(type) {
        const icons = {
            'aquarium': 'fas fa-fish',
            'pet-feeder': 'fas fa-paw',
            'toilet': 'fas fa-toilet',
            'water-valve': 'fas fa-tint',
            'camera': 'fas fa-video',
            'sensor': 'fas fa-thermometer-half',
            'webled': 'fas fa-lightbulb',
            'unknown': 'fas fa-microchip'
        };
        return icons[type] || icons.unknown;
    }

    formatTime(date) {
        const now = new Date();
        const diff = now - date;
        
        if (diff < 60000) return 'Just now';
        if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
        if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
        return date.toLocaleDateString();
    }

    filterDevices() {
        const typeFilter = document.getElementById('deviceTypeFilter').value;
        const statusFilter = document.getElementById('statusFilter').value;

        document.querySelectorAll('.device-card').forEach(card => {
            const device = this.devices.get(card.dataset.deviceId);
            if (!device) return;

            const typeMatch = !typeFilter || device.type === typeFilter;
            const statusMatch = !statusFilter || device.status === statusFilter;

            card.style.display = typeMatch && statusMatch ? 'block' : 'none';
        });
    }

    async openDevice(deviceId) {
        const device = this.devices.get(deviceId);
        if (!device) return;

        // Show device modal
        document.getElementById('modalDeviceName').textContent = device.name;
        document.getElementById('deviceModal').classList.add('active');

        // Load device controls
        await this.loadDeviceControls(device);
    }

    async loadDeviceControls(device) {
        const controlsContainer = document.getElementById('deviceControls');
        controlsContainer.innerHTML = '<div class="text-center"><i class="fas fa-spinner fa-spin"></i> Loading controls...</div>';

        try {
            console.log('Loading controls for device:', device);
            console.log('Device manager available:', !!window.deviceManager);
            
            const controls = await window.deviceManager.getDeviceControls(device);
            console.log('Controls loaded:', controls);
            
            controlsContainer.innerHTML = controls;
            
            // Add event listeners for webled controls
            this.setupWebLedControls();
        } catch (error) {
            console.error('Error loading device controls:', error);
            controlsContainer.innerHTML = `
                <div class="text-center">
                    <i class="fas fa-exclamation-triangle" style="color: var(--warning-color); font-size: 2rem; margin-bottom: 1rem;"></i>
                    <h4>Unable to load controls</h4>
                    <p>${error.message}</p>
                </div>
            `;
        }
    }

    setupWebLedControls() {
        // Setup brightness slider
        const brightnessSlider = document.getElementById('brightnessSlider');
        const brightnessValue = document.getElementById('brightnessValue');
        
        if (brightnessSlider && brightnessValue) {
            brightnessSlider.addEventListener('input', function() {
                brightnessValue.textContent = this.value;
            });
        }

        // Setup color picker
        const colorPicker = document.getElementById('colorPicker');
        if (colorPicker) {
            colorPicker.addEventListener('change', function() {
                console.log('Color changed to:', this.value);
            });
        }
    }

    async getDeviceControls(device) {
        // This would be implemented based on the specific device type
        // For now, return a generic control interface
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
                        <button class="btn btn-primary" onclick="app.sendCommand('${device.id}', 'restart')">
                            <i class="fas fa-redo"></i> Restart Device
                        </button>
                        <button class="btn btn-secondary" onclick="app.sendCommand('${device.id}', 'status')">
                            <i class="fas fa-info"></i> Get Status
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    async sendCommand(deviceId, command) {
        const device = this.devices.get(deviceId);
        if (!device) return;

        try {
            const response = await fetch(`http://${device.ip}:${device.port}/api/${command}`, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${btoa(`${this.settings.defaultUsername}:${this.settings.defaultPassword}`)}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ command: command })
            });

            if (response.ok) {
                this.showToast(`Command ${command} sent successfully`, 'success');
            } else {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error) {
            this.showToast(`Failed to send command: ${error.message}`, 'error');
        }
    }

    async refreshDevice(deviceId) {
        const device = this.devices.get(deviceId);
        if (!device) return;

        try {
            const deviceInfo = await this.getDeviceInfo(device.ip, device.port);
            if (deviceInfo) {
                this.devices.set(deviceId, { ...device, ...deviceInfo });
                this.renderDevices();
                this.showToast('Device refreshed successfully', 'success');
            }
        } catch (error) {
            this.showToast('Failed to refresh device', 'error');
        }
    }

    // Manual device type override for testing
    setDeviceType(deviceId, newType) {
        const device = this.devices.get(deviceId);
        if (!device) return;

        device.type = newType;
        this.devices.set(deviceId, device);
        this.renderDevices();
        this.showToast(`Device type set to ${newType}`, 'success');
    }

    updateDiscoveryStatus(message) {
        document.getElementById('discoveryStatus').textContent = message;
    }

    showSettings() {
        document.getElementById('settingsModal').classList.add('active');
        this.loadSettingsForm();
    }

    hideSettings() {
        document.getElementById('settingsModal').classList.remove('active');
    }

    loadSettingsForm() {
        document.getElementById('networkRange').value = this.settings.networkRange || '192.168.1.0/24';
        document.getElementById('scanTimeout').value = this.settings.scanTimeout || 60;
        document.getElementById('defaultUsername').value = this.settings.defaultUsername || 'admin';
        document.getElementById('defaultPassword').value = this.settings.defaultPassword || '';
        document.getElementById('autoScan').checked = this.settings.autoScan !== false;
        document.getElementById('notifications').checked = this.settings.notifications !== false;
    }

    saveSettings() {
        this.settings = {
            networkRange: document.getElementById('networkRange').value,
            scanTimeout: parseInt(document.getElementById('scanTimeout').value),
            defaultUsername: document.getElementById('defaultUsername').value,
            defaultPassword: document.getElementById('defaultPassword').value,
            autoScan: document.getElementById('autoScan').checked,
            notifications: document.getElementById('notifications').checked
        };

        localStorage.setItem('shd_settings', JSON.stringify(this.settings));
        this.hideSettings();
        this.showToast('Settings saved successfully', 'success');
    }

    loadSettings() {
        const saved = localStorage.getItem('shd_settings');
        return saved ? JSON.parse(saved) : {
            networkRange: '192.168.1.0/24',
            scanTimeout: 60, // Increased from 30 to 60 seconds
            defaultUsername: 'admin',
            defaultPassword: '1rQBr6lqYRBCVWZ0Ujv6hJt2kF+/9AJ+/cAqj29FjXw=',
            autoScan: true,
            notifications: true
        };
    }

    handleNavigation(section) {
        // Update navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-section="${section}"]`).classList.add('active');

        // Handle section content (to be implemented)
        console.log('Navigating to:', section);
    }

    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;

        const container = document.getElementById('toastContainer');
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => {
                container.removeChild(toast);
            }, 300);
        }, 3000);
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Make sure device manager is available
    if (!window.deviceManager) {
        console.error('Device manager not found!');
        window.deviceManager = new DeviceManager();
    }
    
    window.app = new SmartHomeDesignApp();
});

// Close modals when clicking outside
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
    }
});

// Close device modal
document.getElementById('closeModal').addEventListener('click', () => {
    document.getElementById('deviceModal').classList.remove('active');
});
