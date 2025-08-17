// Smart Home Design UI Manager
class UIManager {
    constructor() {
        this.currentSection = 'devices';
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Handle navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const section = e.currentTarget.dataset.section;
                this.navigateToSection(section);
            });
        });

        // Handle modal interactions
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                this.closeModal(e.target);
            }
        });

        // Handle keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            this.handleKeyboardShortcuts(e);
        });

        // Handle device card interactions
        document.addEventListener('click', (e) => {
            if (e.target.closest('.device-card')) {
                const deviceId = e.target.closest('.device-card').dataset.deviceId;
                if (deviceId && !e.target.closest('.device-actions')) {
                    this.openDeviceModal(deviceId);
                }
            }
        });
    }

    navigateToSection(section) {
        // Update navigation state
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-section="${section}"]`).classList.add('active');

        this.currentSection = section;
        this.showSection(section);
    }

    showSection(section) {
        // Hide all sections
        document.querySelectorAll('.section').forEach(s => {
            s.style.display = 'none';
        });

        // Show selected section
        const targetSection = document.getElementById(`${section}Section`);
        if (targetSection) {
            targetSection.style.display = 'block';
        }

        // Handle section-specific logic
        switch (section) {
            case 'devices':
                this.showDevicesSection();
                break;
        }
    }

    showDevicesSection() {
        // Devices section is already visible by default
        // Just ensure it's properly displayed
        const devicesSection = document.getElementById('deviceGrid');
        if (devicesSection) {
            devicesSection.style.display = 'block';
        }
    }



    openDeviceModal(deviceId) {
        const device = window.app.devices.get(deviceId);
        if (!device) return;

        document.getElementById('modalDeviceName').textContent = device.name;
        document.getElementById('deviceModal').classList.add('active');

        // Load device controls
        this.loadDeviceControls(device);
    }

    async loadDeviceControls(device) {
        const controlsContainer = document.getElementById('deviceControls');
        controlsContainer.innerHTML = '<div class="text-center"><i class="fas fa-spinner fa-spin"></i> Loading controls...</div>';

        try {
            const controls = await window.deviceManager.getDeviceControls(device);
            controlsContainer.innerHTML = controls;
            
            // Add event listeners for webled controls
            this.setupWebLedControls();
        } catch (error) {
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
    }

    closeModal(modal) {
        modal.classList.remove('active');
    }

    handleKeyboardShortcuts(e) {
        // Ctrl/Cmd + K: Quick device search
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
            e.preventDefault();
            this.focusDeviceSearch();
        }

        // Escape: Close modals
        if (e.key === 'Escape') {
            const activeModal = document.querySelector('.modal.active');
            if (activeModal) {
                this.closeModal(activeModal);
            }
        }

        // Ctrl/Cmd + S: Open settings
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault();
            window.app.showSettings();
        }
    }

    focusDeviceSearch() {
        // Create a quick search overlay
        const searchOverlay = document.createElement('div');
        searchOverlay.className = 'search-overlay';
        searchOverlay.innerHTML = `
            <div class="search-modal">
                <div class="search-header">
                    <h3>Quick Device Search</h3>
                    <button class="search-close">&times;</button>
                </div>
                <div class="search-content">
                    <input type="text" class="search-input" placeholder="Search devices...">
                    <div class="search-results"></div>
                </div>
            </div>
        `;

        document.body.appendChild(searchOverlay);

        const searchInput = searchOverlay.querySelector('.search-input');
        const searchResults = searchOverlay.querySelector('.search-results');
        const closeBtn = searchOverlay.querySelector('.search-close');

        searchInput.focus();

        // Handle search
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            this.performQuickSearch(query, searchResults);
        });

        // Handle close
        closeBtn.addEventListener('click', () => {
            document.body.removeChild(searchOverlay);
        });

        searchOverlay.addEventListener('click', (e) => {
            if (e.target === searchOverlay) {
                document.body.removeChild(searchOverlay);
            }
        });
    }

    performQuickSearch(query, resultsContainer) {
        if (!query) {
            resultsContainer.innerHTML = '';
            return;
        }

        const devices = Array.from(window.app.devices.values());
        const matches = devices.filter(device => 
            device.name.toLowerCase().includes(query) ||
            device.type.toLowerCase().includes(query) ||
            device.ip.includes(query)
        );

        resultsContainer.innerHTML = matches.map(device => `
            <div class="search-result" onclick="uiManager.openDeviceModal('${device.id}'); document.querySelector('.search-overlay').remove();">
                <div class="result-info">
                    <h4>${device.name}</h4>
                    <p>${device.type} • ${device.ip}</p>
                </div>
                <div class="result-status ${device.status}">${device.status}</div>
            </div>
        `).join('');
    }

    showToast(message, type = 'info', duration = 3000) {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;

        const container = document.getElementById('toastContainer');
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => {
                if (container.contains(toast)) {
                    container.removeChild(toast);
                }
            }, 300);
        }, duration);
    }

    updateDeviceStatus(deviceId, status) {
        const deviceCard = document.querySelector(`[data-device-id="${deviceId}"]`);
        if (deviceCard) {
            deviceCard.className = `device-card ${status}`;
            const statusElement = deviceCard.querySelector('.device-status');
            if (statusElement) {
                statusElement.className = `device-status ${status}`;
                statusElement.textContent = status;
            }
        }
    }

    refreshDeviceList() {
        window.app.renderDevices();
    }
}

// Add additional CSS for search functionality
const additionalStyles = `

    .search-overlay {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding-top: 10vh;
        z-index: 2000;
    }

    .search-modal {
        background: var(--surface-color);
        border-radius: var(--border-radius);
        width: 90%;
        max-width: 600px;
        box-shadow: var(--shadow-lg);
        animation: modalSlideIn 0.3s ease-out;
    }

    .search-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1.5rem;
        border-bottom: 1px solid var(--border-color);
    }

    .search-close {
        background: none;
        border: none;
        font-size: 1.5rem;
        color: var(--text-secondary);
        cursor: pointer;
        padding: 0.5rem;
    }

    .search-content {
        padding: 1.5rem;
    }

    .search-input {
        width: 100%;
        padding: 1rem;
        border: 1px solid var(--border-color);
        border-radius: var(--border-radius);
        font-size: 1rem;
        margin-bottom: 1rem;
    }

    .search-results {
        max-height: 400px;
        overflow-y: auto;
    }

    .search-result {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1rem;
        border: 1px solid var(--border-color);
        border-radius: var(--border-radius);
        margin-bottom: 0.5rem;
        cursor: pointer;
        transition: var(--transition);
    }

    .search-result:hover {
        background-color: var(--background-color);
        border-color: var(--primary-color);
    }

    .result-info h4 {
        margin: 0 0 0.25rem 0;
        color: var(--text-primary);
    }

    .result-info p {
        margin: 0;
        color: var(--text-secondary);
        font-size: 0.875rem;
    }

    .result-status {
        font-size: 0.75rem;
        padding: 0.25rem 0.5rem;
        border-radius: 12px;
        font-weight: 500;
    }

    .result-status.online {
        background-color: #dcfce7;
        color: #166534;
    }

    .result-status.offline {
        background-color: #fee2e2;
        color: #991b1b;
    }
`;

// Add styles to document
const styleSheet = document.createElement('style');
styleSheet.textContent = additionalStyles;
document.head.appendChild(styleSheet);

// Initialize UI manager
window.uiManager = new UIManager();
