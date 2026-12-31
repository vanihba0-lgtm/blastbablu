//! BLAST BABLU! — Tauri 2 Desktop Entry Point Scaffold
//! Registers native LAN discovery & transport commands for Windows builds.
//! NOTE: Not compiled on this dev machine (Rust/Cargo toolchain not installed).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod lan_transport;

use lan_transport::{
    lan_connect_to_room, lan_discover_rooms, lan_send_raw, lan_start_advertising,
    lan_stop_advertising, LanDiscoveryState,
};

fn main() {
    tauri::Builder::default()
        .manage(LanDiscoveryState::default())
        .invoke_handler(tauri::generate_handler![
            lan_discover_rooms,
            lan_start_advertising,
            lan_stop_advertising,
            lan_connect_to_room,
            lan_send_raw,
        ])
        .run(tauri::generate_context!())
        .expect("error while running BLAST BABLU! Tauri application");
}
