//! Saves are files in the game's own folder, one per save: a line about it, then the campaign, packed. Every write goes to a side file first and takes the old
//! one's place only when it is whole on the disk, so a crash or a full disk never costs the save that was there.
use std::{fs, io::{BufRead, BufReader, Read, Write}, path::PathBuf};
use tauri::{ipc::{InvokeBody, Request, Response}, AppHandle, Manager};

/// The folder: the game's own data folder, or the one named by AETHERION_SAVE_DIR (tests never touch the player's saves).
fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = match std::env::var_os("AETHERION_SAVE_DIR") {
        Some(d) if !d.is_empty() => PathBuf::from(d),
        _ => app.path().app_data_dir().map_err(|e| e.to_string())?.join("saves"),
    };
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn file(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    if id.is_empty() || id.len() > 80 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("not the name of a save".into());
    }
    Ok(folder(app)?.join(format!("{id}.save")))
}

/// The first line of every save.
#[tauri::command(async)]
pub fn save_list(app: AppHandle) -> Result<Vec<String>, String> {
    let mut out = vec![];
    for e in fs::read_dir(folder(&app)?).map_err(|e| e.to_string())?.flatten() {
        if e.path().extension().and_then(|x| x.to_str()) != Some("save") { continue; }
        let Ok(f) = fs::File::open(e.path()) else { continue };
        let mut line = vec![];
        if BufReader::new(f.take(512 * 1024)).read_until(b'\n', &mut line).is_ok() && line.ends_with(b"\n") {
            if let Ok(s) = String::from_utf8(line) { out.push(s); }
        }
    }
    Ok(out)
}

#[tauri::command(async)]
pub fn save_read(app: AppHandle, id: String) -> Result<Response, String> {
    fs::read(file(&app, &id)?).map(Response::new).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn save_write(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let id = request.headers().get("save-id").and_then(|v| v.to_str().ok()).ok_or("no name")?.to_string();
    let InvokeBody::Raw(bytes) = request.body() else { return Err("no content".into()) };
    let to = file(&app, &id)?;
    let side = to.with_extension("part");
    let put = || -> std::io::Result<()> {
        let mut f = fs::File::create(&side)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&side, &to)
    };
    put().map_err(|e| { let _ = fs::remove_file(&side); e.to_string() })
}

/// A picture the player asked for, in the Pictures folder of this computer (beside the saves when a test has named a folder of its own). Never writes over another.
#[tauri::command(async)]
pub fn picture_save(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let name = request.headers().get("picture-name").and_then(|v| v.to_str().ok()).ok_or("no name")?.to_string();
    if name.is_empty() || name.len() > 80 || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == ' ') { return Err("not a name".into()); }
    let InvokeBody::Raw(bytes) = request.body() else { return Err("no content".into()) };
    let dir = match std::env::var_os("AETHERION_SAVE_DIR") {
        Some(d) if !d.is_empty() => PathBuf::from(d),
        _ => app.path().picture_dir().map_err(|e| e.to_string())?,
    }.join("Daisy Doctrine");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let to = (1..1000).map(|i| dir.join(if i == 1 { format!("{name}.png") } else { format!("{name} {i}.png") })).find(|p| !p.exists()).ok_or("too many")?;
    fs::write(&to, bytes).map_err(|e| e.to_string())?;
    Ok(to.to_string_lossy().into_owned())
}

#[tauri::command(async)]
pub fn save_delete(app: AppHandle, id: String) -> Result<(), String> {
    let f = file(&app, &id)?;
    if f.exists() { fs::remove_file(f).map_err(|e| e.to_string())?; }
    Ok(())
}
