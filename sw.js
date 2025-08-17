// Smart Home Design PWA Service Worker
const CACHE_NAME = 'shd-control-v1';
const STATIC_CACHE = 'shd-static-v1';
const DYNAMIC_CACHE = 'shd-dynamic-v1';

// Files to cache for offline functionality
const STATIC_FILES = [
    '/',
    '/index.html',
    '/styles.css',
    '/app.js',
    '/deviceManager.js',
    '/uiManager.js',
    '/manifest.json',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/webfonts/fa-solid-900.woff2'
];

// Install event - cache static files
self.addEventListener('install', event => {
    console.log('Service Worker installing...');
    
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then(cache => {
                console.log('Caching static files');
                return cache.addAll(STATIC_FILES);
            })
            .then(() => {
                console.log('Static files cached successfully');
                return self.skipWaiting();
            })
            .catch(error => {
                console.error('Failed to cache static files:', error);
            })
    );
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
    console.log('Service Worker activating...');
    
    event.waitUntil(
        caches.keys()
            .then(cacheNames => {
                return Promise.all(
                    cacheNames.map(cacheName => {
                        if (cacheName !== STATIC_CACHE && cacheName !== DYNAMIC_CACHE) {
                            console.log('Deleting old cache:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
            .then(() => {
                console.log('Service Worker activated');
                return self.clients.claim();
            })
    );
});

// Fetch event - serve from cache or network
self.addEventListener('fetch', event => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests
    if (request.method !== 'GET') {
        return;
    }

    // Handle different types of requests
    if (url.origin === self.location.origin) {
        // Same-origin requests
        event.respondWith(handleSameOriginRequest(request));
    } else if (url.origin === 'https://cdnjs.cloudflare.com') {
        // CDN requests
        event.respondWith(handleCDNRequest(request));
    } else {
        // External API requests (device communication)
        event.respondWith(handleExternalRequest(request));
    }
});

async function handleSameOriginRequest(request) {
    try {
        // Try network first for dynamic content
        const networkResponse = await fetch(request);
        
        if (networkResponse.ok) {
            // Cache successful responses
            const cache = await caches.open(DYNAMIC_CACHE);
            cache.put(request, networkResponse.clone());
        }
        
        return networkResponse;
    } catch (error) {
        // Fallback to cache
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            return cachedResponse;
        }
        
        // Return offline page for navigation requests
        if (request.destination === 'document') {
            return caches.match('/index.html');
        }
        
        throw error;
    }
}

async function handleCDNRequest(request) {
    try {
        // Try cache first for CDN resources
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            return cachedResponse;
        }
        
        // Fallback to network
        const networkResponse = await fetch(request);
        if (networkResponse.ok) {
            const cache = await caches.open(STATIC_CACHE);
            cache.put(request, networkResponse.clone());
        }
        
        return networkResponse;
    } catch (error) {
        // Return a fallback response for critical resources
        if (request.url.includes('font-awesome')) {
            return new Response('', {
                status: 200,
                headers: { 'Content-Type': 'text/css' }
            });
        }
        throw error;
    }
}

async function handleExternalRequest(request) {
    // For device communication, always try network first
    try {
        const response = await fetch(request);
        return response;
    } catch (error) {
        // Return offline indicator for failed device requests
        return new Response(JSON.stringify({
            error: 'Device offline',
            message: 'Unable to connect to device'
        }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

// Background sync for device discovery
self.addEventListener('sync', event => {
    if (event.tag === 'device-discovery') {
        console.log('Background sync: device discovery');
        event.waitUntil(performBackgroundDeviceDiscovery());
    }
});

async function performBackgroundDeviceDiscovery() {
    try {
        // Get all clients
        const clients = await self.clients.matchAll();
        
        // Send message to main app
        clients.forEach(client => {
            client.postMessage({
                type: 'background-discovery',
                timestamp: Date.now()
            });
        });
    } catch (error) {
        console.error('Background device discovery failed:', error);
    }
}

// Push notifications for device events
self.addEventListener('push', event => {
    console.log('Push notification received:', event);
    
    const options = {
        body: event.data ? event.data.text() : 'New device event',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-72x72.png',
        vibrate: [100, 50, 100],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: 1
        },
        actions: [
            {
                action: 'explore',
                title: 'View Device',
                icon: '/icons/icon-72x72.png'
            },
            {
                action: 'close',
                title: 'Close',
                icon: '/icons/icon-72x72.png'
            }
        ]
    };

    event.waitUntil(
        self.registration.showNotification('Smart Home Design', options)
    );
});

// Handle notification clicks
self.addEventListener('notificationclick', event => {
    console.log('Notification clicked:', event);
    
    event.notification.close();

    if (event.action === 'explore') {
        // Open the app to device view
        event.waitUntil(
            clients.openWindow('/?action=devices')
        );
    } else if (event.action === 'close') {
        // Just close the notification
        return;
    } else {
        // Default action - open the app
        event.waitUntil(
            clients.openWindow('/')
        );
    }
});

// Handle messages from main app
self.addEventListener('message', event => {
    console.log('Service Worker received message:', event.data);
    
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
    
    if (event.data && event.data.type === 'CACHE_DEVICE_DATA') {
        cacheDeviceData(event.data.deviceId, event.data.data);
    }
});

async function cacheDeviceData(deviceId, data) {
    try {
        const cache = await caches.open(DYNAMIC_CACHE);
        const response = new Response(JSON.stringify(data), {
            headers: { 'Content-Type': 'application/json' }
        });
        
        await cache.put(`/api/device/${deviceId}`, response);
        console.log('Device data cached:', deviceId);
    } catch (error) {
        console.error('Failed to cache device data:', error);
    }
}

// Periodic background sync for device status updates
self.addEventListener('periodicsync', event => {
    if (event.tag === 'device-status-check') {
        console.log('Periodic sync: device status check');
        event.waitUntil(checkDeviceStatus());
    }
});

async function checkDeviceStatus() {
    try {
        // Get cached device list
        const cache = await caches.open(DYNAMIC_CACHE);
        const deviceListResponse = await cache.match('/api/devices');
        
        if (deviceListResponse) {
            const devices = await deviceListResponse.json();
            
            // Check status of each device
            for (const device of devices) {
                try {
                    const response = await fetch(`http://${device.ip}:${device.port}/api/status`, {
                        method: 'GET',
                        timeout: 5000
                    });
                    
                    if (!response.ok) {
                        // Device might be offline
                        await notifyDeviceStatus(device, 'offline');
                    }
                } catch (error) {
                    // Device is offline
                    await notifyDeviceStatus(device, 'offline');
                }
            }
        }
    } catch (error) {
        console.error('Device status check failed:', error);
    }
}

async function notifyDeviceStatus(device, status) {
    const options = {
        body: `${device.name} is ${status}`,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-72x72.png',
        tag: `device-${device.id}`,
        data: {
            deviceId: device.id,
            status: status
        }
    };

    await self.registration.showNotification('Device Status Update', options);
}
