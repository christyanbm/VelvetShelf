#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::{fs, path::{Path, PathBuf}, process::Command, sync::Mutex, time::{SystemTime, UNIX_EPOCH}};
use tauri::{Manager, State};

struct App { db: Mutex<Connection>, covers: PathBuf }

#[derive(Serialize, Deserialize)]
struct Game { id: Option<i64>, name: String, exe: String, engine: String, cover: String }

fn err<E: ToString>(e: E) -> String { e.to_string() }

#[tauri::command]
fn list_games(app: State<App>) -> Result<Vec<Game>, String> {
    let db = app.db.lock().map_err(err)?;
    let mut q = db.prepare("SELECT id,name,exe,engine,cover FROM games ORDER BY name COLLATE NOCASE").map_err(err)?;
    let rows = q.query_map([], |r| Ok(Game {
        id: r.get(0)?, name: r.get(1)?, exe: r.get(2)?, engine: r.get(3)?, cover: r.get(4)?,
    })).map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}

/// Copia la imagen a la carpeta de la app (si aún no está ahí).
fn keep_cover(dir: &Path, src: &str) -> Result<String, String> {
    let path = Path::new(src);
    if src.is_empty() || path.starts_with(dir) { return Ok(src.into()); }
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_nanos();
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("png");
    let dest = dir.join(format!("{stamp}.{ext}"));
    fs::copy(path, &dest).map_err(err)?;
    Ok(dest.to_string_lossy().into_owned())
}

fn cover_of(db: &Connection, id: i64) -> Result<String, String> {
    db.query_row("SELECT cover FROM games WHERE id=?1", [id], |r| r.get(0)).map_err(err)
}

#[tauri::command]
fn save_game(app: State<App>, game: Game) -> Result<(), String> {
    let db = app.db.lock().map_err(err)?;
    let cover = keep_cover(&app.covers, &game.cover)?;
    match game.id {
        None => {
            db.execute("INSERT INTO games(name,exe,engine,cover) VALUES(?1,?2,?3,?4)",
                params![game.name, game.exe, game.engine, cover]).map_err(err)?;
        }
        Some(id) => {
            let old = cover_of(&db, id)?;
            db.execute("UPDATE games SET name=?1,exe=?2,engine=?3,cover=?4 WHERE id=?5",
                params![game.name, game.exe, game.engine, cover, id]).map_err(err)?;
            if old != cover && !old.is_empty() { let _ = fs::remove_file(old); }
        }
    }
    Ok(())
}

/// Solo quita el juego de la biblioteca; no borra sus archivos.
#[tauri::command]
fn remove_game(app: State<App>, id: i64) -> Result<(), String> {
    let db = app.db.lock().map_err(err)?;
    let cover = cover_of(&db, id)?;
    db.execute("DELETE FROM games WHERE id=?1", [id]).map_err(err)?;
    if !cover.is_empty() { let _ = fs::remove_file(cover); }
    Ok(())
}

#[tauri::command]
fn launch_game(app: State<App>, id: i64) -> Result<(), String> {
    let exe: String = app.db.lock().map_err(err)?
        .query_row("SELECT exe FROM games WHERE id=?1", [id], |r| r.get(0)).map_err(err)?;
    let dir = Path::new(&exe).parent().ok_or("Ruta inválida")?;
    Command::new(&exe).current_dir(dir).spawn().map_err(err)?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let icon =
                tauri::image::Image::from_bytes(include_bytes!("../icons/velvet-shelf-icon.png"))
                    .map_err(err)?;
            app.get_webview_window("main")
                .ok_or("no se pudo encontrar la ventana principal")?
                .set_icon(icon)
                .map_err(err)?;

            let data = app.path().app_data_dir()?;
            let covers = data.join("covers");
            fs::create_dir_all(&covers)?;
            let db = Connection::open(data.join("biblioteca.db"))?;
            db.execute("CREATE TABLE IF NOT EXISTS games(
                id INTEGER PRIMARY KEY, name TEXT NOT NULL, exe TEXT NOT NULL,
                engine TEXT NOT NULL, cover TEXT NOT NULL)", [])?;
            app.manage(App { db: Mutex::new(db), covers });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![list_games, save_game, remove_game, launch_game])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar la aplicación");
}
