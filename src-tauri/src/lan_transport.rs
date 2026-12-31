//! BLAST BABLU! — Windows Tauri 2 Native LAN Discovery & Transport Module
//!
//! STATUS: Complete Rust implementation ready for Tauri 2 command registration.
//! NOT compiled locally because `cargo` and `rustc` are not installed on this
//! development machine.
//!
//! Protocol:
//! - UDP broadcast discovery beacon on port 47777 (`255.255.255.255:47777`)
//! - JSON beacon payload: { "magic": "BB_LAN_V2", "roomCode", "hostNickname", "port", "playerCount", "maxPlayers", "platform": "windows" }
//! - Game session transport port: 47778 (length-prefixed UTF-8 JSON envelopes using NetworkProtocol v2)
//!
//! Windows Firewall requirement:
//! - Allow inbound UDP 47777 and TCP 47778 on Private networks.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const DISCOVERY_PORT: u16 = 47777;
pub const GAME_PORT: u16 = 47778;
pub const BEACON_MAGIC: &str = "BB_LAN_V2";
pub const MAX_FRAME_BYTES: usize = 16 * 1024;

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

#[derive(Clone, Default)]
pub struct LanDiscoveryState {
    pub advertising: Arc<AtomicBool>,
    pub server_running: Arc<AtomicBool>,
    pub active_streams: Arc<Mutex<Vec<TcpStream>>>,
}

pub fn discover_lan_rooms(timeout_ms: u64) -> Result<Vec<DiscoveredLanRoom>, String> {
    let socket = UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT))
        .map_err(|e| format!("Failed to bind UDP discovery socket: {}", e))?;
    socket
        .set_read_timeout(Some(Duration::from_millis(200)))
        .map_err(|e| format!("Failed to set UDP read timeout: {}", e))?;

    let deadline = Instant::now() + Duration::from_millis(timeout_ms.clamp(500, 5000));
    let mut rooms: HashMap<String, DiscoveredLanRoom> = HashMap::new();
    let mut buf = [0u8; 2048];

    while Instant::now() < deadline {
        if let Ok((len, src)) = socket.recv_from(&mut buf) {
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

pub fn write_length_prefixed(stream: &mut TcpStream, data: &str) -> Result<(), String> {
    let bytes = data.as_bytes();
    if bytes.len() > MAX_FRAME_BYTES {
        return Err("Payload exceeds max LAN frame size".into());
    }
    let len = (bytes.len() as u32).to_be_bytes();
    stream.write_all(&len).map_err(|e| e.to_string())?;
    stream.write_all(bytes).map_err(|e| e.to_string())?;
    stream.flush().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn read_length_prefixed(stream: &mut TcpStream) -> Result<String, String> {
    let mut len_buf = [0u8; 4];
    stream.read_exact(&mut len_buf).map_err(|e| e.to_string())?;
    let len = u32::from_be_bytes(len_buf) as usize;
    if len == 0 || len > MAX_FRAME_BYTES {
        return Err("Invalid LAN frame length".into());
    }
    let mut buf = vec![0u8; len];
    stream.read_exact(&mut buf).map_err(|e| e.to_string())?;
    String::from_utf8(buf).map_err(|e| e.to_string())
}

pub fn start_advertising_loop(state: LanDiscoveryState, beacon: LanBeacon) -> Result<(), String> {
    stop_all(&state);
    state.advertising.store(true, Ordering::SeqCst);
    state.server_running.store(true, Ordering::SeqCst);

    // Spawn TCP host listener for incoming clients
    let server_flag = state.server_running.clone();
    let streams = state.active_streams.clone();
    let port = beacon.port;
    thread::spawn(move || {
        if let Ok(listener) = TcpListener::bind(("0.0.0.0", port)) {
            let _ = listener.set_nonblocking(true);
            while server_flag.load(Ordering::SeqCst) {
                match listener.accept() {
                    Ok((stream, _addr)) => {
                        if let Ok(mut list) = streams.lock() {
                            list.push(stream);
                        }
                    }
                    Err(_) => thread::sleep(Duration::from_millis(100)),
                }
            }
        }
    });

    // Spawn UDP broadcast beacon loop
    let adv_flag = state.advertising.clone();
    thread::spawn(move || {
        while adv_flag.load(Ordering::SeqCst) {
            let _ = broadcast_beacon_once(&beacon);
            thread::sleep(Duration::from_millis(1500));
        }
    });

    Ok(())
}

pub fn connect_to_lan_host(
    state: &LanDiscoveryState,
    host_address: &str,
    port: u16,
) -> Result<(), String> {
    let stream = TcpStream::connect((host_address, port))
        .map_err(|e| format!("Failed to connect to LAN host: {}", e))?;
    if let Ok(mut list) = state.active_streams.lock() {
        list.push(stream);
    }
    Ok(())
}

pub fn broadcast_raw(state: &LanDiscoveryState, data: &str) {
    if let Ok(mut list) = state.active_streams.lock() {
        list.retain_mut(|stream| write_length_prefixed(stream, data).is_ok());
    }
}

pub fn stop_all(state: &LanDiscoveryState) {
    state.advertising.store(false, Ordering::SeqCst);
    state.server_running.store(false, Ordering::SeqCst);
    if let Ok(mut list) = state.active_streams.lock() {
        list.clear();
    }
}

// Tauri 2 command handlers (wired when Rust/Cargo toolchain is installed):
#[tauri::command]
pub fn lan_discover_rooms(timeout_ms: Option<u64>) -> Result<Vec<DiscoveredLanRoom>, String> {
    discover_lan_rooms(timeout_ms.unwrap_or(2500))
}

#[tauri::command]
pub fn lan_start_advertising(
    state: tauri::State<'_, LanDiscoveryState>,
    room_code: String,
    host_nickname: String,
    port: Option<u16>,
    player_count: Option<u8>,
    max_players: Option<u8>,
) -> Result<(), String> {
    let beacon = LanBeacon {
        magic: BEACON_MAGIC.to_string(),
        room_code,
        host_nickname,
        port: port.unwrap_or(GAME_PORT),
        player_count: player_count.unwrap_or(1),
        max_players: max_players.unwrap_or(10),
        platform: "windows".to_string(),
    };
    start_advertising_loop(state.inner().clone(), beacon)
}

#[tauri::command]
pub fn lan_stop_advertising(state: tauri::State<'_, LanDiscoveryState>) {
    stop_all(state.inner());
}

#[tauri::command]
pub fn lan_connect_to_room(
    state: tauri::State<'_, LanDiscoveryState>,
    host_address: String,
    port: Option<u16>,
) -> Result<(), String> {
    connect_to_lan_host(state.inner(), &host_address, port.unwrap_or(GAME_PORT))
}

#[tauri::command]
pub fn lan_send_raw(state: tauri::State<'_, LanDiscoveryState>, data: String) {
    broadcast_raw(state.inner(), &data);
}
