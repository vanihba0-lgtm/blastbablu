//! BLAST BABLU! — Windows Tauri 2 Native LAN Discovery Module (Scaffolding)
//!
//! STATUS: Written & structured for Tauri 2, NOT compiled locally because
//! `cargo` and `rustc` are not installed on this development machine.
//!
//! Protocol:
//! - UDP broadcast discovery beacon on port 47777 (`255.255.255.255:47777`)
//! - JSON beacon payload: { "magic": "BB_LAN_V2", "roomCode", "hostNickname", "port", "playerCount", "maxPlayers", "platform": "windows" }
//! - Game session transport port: 47778 (TCP length-prefixed JSON envelopes using NetworkProtocol v2)
//!
//! Windows Firewall note:
//! - Installer/first-run must allow inbound UDP 47777 and TCP 47778 on Private networks.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::UdpSocket;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const DISCOVERY_PORT: u16 = 47777;
pub const GAME_PORT: u16 = 47778;
pub const BEACON_MAGIC: &str = "BB_LAN_V2";
pub const ROOM_EXPIRE_SECS: u64 = 10;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanBeacon {
    pub magic: String,
    #[serde(rename = "roomCode")]
    pub room_code: String,
    #[serde(rename = "hostNickname")]
    pub host_nickname: String,
    pub port: u16,
    #[serde(rename = "playerCount")]
    pub player_count: u8,
    #[serde(rename = "maxPlayers")]
    pub max_players: u8,
    pub platform: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscoveredLanRoom {
    #[serde(rename = "roomCode")]
    pub room_code: String,
    #[serde(rename = "hostNickname")]
    pub host_nickname: String,
    #[serde(rename = "hostAddress")]
    pub host_address: String,
    pub port: u16,
    #[serde(rename = "playerCount")]
    pub player_count: u8,
    #[serde(rename = "maxPlayers")]
    pub max_players: u8,
    pub platform: String,
    #[serde(rename = "discoveredAtMs")]
    pub discovered_at_ms: u64,
}

#[derive(Default)]
pub struct LanDiscoveryState {
    pub advertising: Arc<Mutex<Option<LanBeacon>>>,
    pub discovered: Arc<Mutex<HashMap<String, (DiscoveredLanRoom, Instant)>>>,
}

pub fn discover_lan_rooms(timeout_ms: u64) -> Result<Vec<DiscoveredLanRoom>, String> {
    let socket = UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT))
        .map_err(|e| format!("Failed to bind UDP discovery socket: {}", e))?;
    socket
        .set_read_timeout(Some(Duration::from_millis(200)))
        .map_err(|e| format!("Failed to set UDP read timeout: {}", e))?;

    let deadline = Instant::now() + Duration::from_millis(timeout_ms.max(500).min(5000));
    let mut rooms: HashMap<String, DiscoveredLanRoom> = HashMap::new();
    let mut buf = [0u8; 2048];

    while Instant::now() < deadline {
        match socket.recv_from(&mut buf) {
            Ok((len, src)) => {
                if let Ok(beacon) = serde_json::from_slice::<LanBeacon>(&buf[..len]) {
                    if beacon.magic == BEACON_MAGIC {
                        let now_ms = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_millis() as u64)
                            .unwrap_or(0);
                        rooms.insert(
                            beacon.room_code.clone(),
                            DiscoveredLanRoom {
                                room_code: beacon.room_code,
                                host_nickname: beacon.host_nickname,
                                host_address: src.ip().to_string(),
                                port: beacon.port,
                                player_count: beacon.player_count,
                                max_players: beacon.max_players,
                                platform: beacon.platform,
                                discovered_at_ms: now_ms,
                            },
                        );
                    }
                }
            }
            Err(_) => continue,
        }
    }

    Ok(rooms.into_values().collect())
}

pub fn broadcast_beacon_once(beacon: &LanBeacon) -> Result<(), String> {
    let socket = UdpSocket::bind(("0.0.0.0", 0))
        .map_err(|e| format!("Failed to create UDP broadcast socket: {}", e))?;
    socket
        .set_broadcast(true)
        .map_err(|e| format!("Failed to enable UDP broadcast: {}", e))?;
    let payload = serde_json::to_vec(beacon)
        .map_err(|e| format!("Failed to serialize LAN beacon: {}", e))?;
    socket
        .send_to(&payload, ("255.255.255.255", DISCOVERY_PORT))
        .map_err(|e| format!("Failed to send LAN beacon: {}", e))?;
    Ok(())
}
