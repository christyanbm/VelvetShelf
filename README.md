# Biblioteca de Juegos (Tauri v2 + SQLite, Windows)

## Requisitos (solo para programar)
- Node.js LTS
- Rust (rustup) y las "Desktop development with C++" de Visual Studio Build Tools
- WebView2 (ya viene en Windows 10/11 actualizados)

## Uso
    npm install
    npm run tauri dev      # probar
    npm run tauri build    # crear instalador en src-tauri/target/release/bundle/nsis

La primera compilación necesita internet. La app instalada funciona sin conexión.
La base de datos y las carátulas se guardan en %APPDATA%\com.christian.bibliotecajuegos
# VelvetShelf
# VelvetShelf
