// Market Mentor Tauri shell.
//
// The shell only hosts the React UI, which talks to the local Python core on
// 127.0.0.1:8787. No trading or order logic exists anywhere in this app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Market Mentor");
}
