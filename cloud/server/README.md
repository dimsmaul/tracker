# Cloud

Server menerima HTTP biasa. TLS ditangani reverse proxy di depannya; jangan ekspos port ini langsung.

## Menjalankan

```sh
echo 'kata-sandi' | cargo run -- hash-password
export DATABASE_URL=postgres://user:pass@127.0.0.1:5432/tracker
export ADMIN_USER=admin
export ADMIN_PASSWORD_HASH='$argon2id$...'
cargo run
```

- Tulis hash dengan tanda kutip tunggal karena berisi `$`.
- `BIND_ADDR` default `127.0.0.1:8080`.
- `COOKIE_INSECURE=1` hanya untuk tes lokal tanpa HTTPS.
- Tabel dibuat otomatis saat start.
- Batas login gagal: 10 percobaan per alamat klien dan 100 total, per 15 menit.
- `TRUST_PROXY=1` memakai alamat terakhir di `X-Forwarded-For`. Aktifkan hanya di belakang reverse proxy yang mengisinya.
- Hanya Claude Code dan Codex yang bisa didaftarkan. Daftar tool ada di `TOOLS` pada `src/event.rs`.

## Tes

```sh
DATABASE_URL_TEST=postgres://user:pass@127.0.0.1:5432/tracker_test cargo test
```

Tiap tes membuat schema sendiri, jadi pakai database khusus tes.
