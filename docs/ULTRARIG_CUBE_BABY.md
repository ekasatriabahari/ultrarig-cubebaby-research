# UltraRig untuk M-VAVE / SINCO Cube Baby
## Dokumentasi firmware/editor — reverse engineering source

**Basis analisis:** repo `ekasatriabahari/ultrarig-cubebaby-research`, branch `main`, source editor `app-extracted/www/index.html` (SHA `73d11d2f04c227154ea3244426304960909e301f`), `app-extracted/page.json` (alpha14.1, build 2026-12-09) dan modul `app-extracted/lib/*`.

> **Batas versi:** dokumen ini menjelaskan implementasi yang benar-benar terdapat pada source editor Cube yang diekstrak (UltraRig 14.1 / alpha14.1). Situs UltraRig saat dokumentasi dibuat telah mengumumkan Cube Baby alpha 15/U39. Jangan menganggap setiap detail protokol, jumlah efek, atau kapasitas IR pada versi 14.1 identik dengan firmware U39/alpha15. Data yang membutuhkan jawaban perangkat ditandai demikian.

---

## 1. Ringkasan arsitektur

UltraRig Cube menggunakan USB MIDI sebagai transport, dengan dua lapisan protokol:

1. **Binary SysEx transport** — identifikasi, read/write memori terproteksi, mailbox, telemetry, dan transfer IR.
2. **CubeText** — baris perintah ASCII yang dibungkus ke SysEx command 85. Lapisan ini menjalankan editor umum: daftar efek dan parameter, chain, preset/scenes, mixer, dan fitur lain.

Editor tidak memakai satu protokol MIDI standar untuk seluruh operasi. Perintah editor seperti `FXT` dan `FXS` adalah teks ASCII yang dikirim melalui SysEx; bukan MIDI CC.

### Alur koneksi Cube

1. Minta akses Web MIDI dengan SysEx: `navigator.requestMIDIAccess({sysex:true})`.
2. Cari port input dan output yang dikenali sebagai USB MIDI/Cube.
3. Kirim IDENT (command 17).
4. Validasi nama identitas harus tepat `SINCO-CubeBaby`.
5. Kirim CubeText `PING`; jika jawaban mengidentifikasi UltraRig B+ maka editor berpindah ke jalur kompatibilitas B+.
6. Baca telemetry 192 byte dari `0x8174E0`.
7. Validasi `UR_MAGIC = 0x55524231` dan telemetry version `>= 5`.
8. Baca mailbox 64 byte dari `0x8175A0`, validasi `MB_MAGIC = 0x314D5255`, version 1.
9. Baca header IRX dari `0x835980`, validasi `IRX_MAGIC = 0x31495255`, version 1, dan slot count 1–2.
10. Editor menandai koneksi dan IR sebagai tervalidasi.

Jika magic telemetry tidak cocok, editor menampilkan bahwa Cube Baby belum memiliki UltraRig patch. Ini berarti aplikasi tidak sekadar mengirim preset ke Cube Baby factory firmware.

---

## 2. USB identity / perangkat

| Field | Nilai source |
|---|---:|
| USB Vendor ID | `0x301A` (12314) |
| Normal Product ID | `0x5555` (21845) |
| Update/load Product ID | `0x2800` (10240) |
| USB identity string | `SINCO-CubeBaby` |
| Editor product | UltraRig Cube Editor |
| Editor version | 14.1.0-cube.a4875c25 |
| UI release/build | alpha14.1 / 2026-12-09 |

Port filter menerima nama yang mengandung USB MIDI/Cube (kecuali nama UltraRig generik), UltraRig Cube, atau USB2.0 device dengan manufacturer yang cocok dengan Smartlink.

**Catatan:** VID/PID adalah identifikasi USB dari modul native helper. Identitas protokol yang sesungguhnya tetap diverifikasi melalui respons SysEx IDENT.

---

## 3. Binary SysEx framing

### 3.1 Bentuk frame

Frame sebelum 7-bit packing:

```
00 59 | CMD | LEN0 LEN1 LEN2 | DATA[LEN] | CHECKSUM
```

- `00 59`: magic/header.
- `CMD`: 1 byte.
- `LEN`: panjang DATA, unsigned 24-bit little-endian.
- `DATA`: payload.
- `CHECKSUM = (~sum(DATA)) & 0xFF`.

Seluruh frame dikemas menjadi SysEx MIDI:

```
F0 <7-bit packed frame> F7
```

### 3.2 7-bit packing

Setiap byte 8-bit diakumulasi LSB-first, lalu dikeluarkan dalam potongan 7-bit. Semua byte di dalam SysEx harus memiliki bit 7 = 0. Byte sisa dikeluarkan sebagai byte 7-bit terakhir. Unpack adalah operasi kebalikannya.

Penting: byte awal yang terlihat pada MIDI monitor adalah hasil packing. Jangan menganggap byte pertama yang terlihat setelah F0 langsung merupakan header internal `00 59`.

### 3.3 Command binary yang ditemukan

| CMD decimal | Hex | Nama/fungsi | Data |
|---:|---:|---|---|
| 17 | `0x11` | IDENT | kosong; jawaban memuat identitas perangkat |
| 18 | `0x12` | VERSION | kosong; disediakan oleh core, pemakaian terbatas |
| 34 | `0x22` | WRITE | header memory descriptor + bytes yang ditulis |
| 35 | `0x23` | READ | header memory descriptor |
| 85 | `0x55` | TEXT | ASCII printable, 1–232 byte |

READ/WRITE menggunakan descriptor 8 byte:

```
04 | ADDRESS (u32 LE) | LENGTH (u16 LE) | 00
```

- Address dihitung sebagai unsigned 32-bit.
- READ length: 1–192 byte.
- WRITE length: 1–224 byte.
- READ/WRITE dibatasi oleh guard editor ke area telemetry/mailbox/IRX yang diizinkan. WRITE tidak bebas ke seluruh flash.
- Jawaban READ harus memuat descriptor yang sama diikuti data.
- WRITE menunggu ACK khusus: `00 59 00 01 00 00 00 FF` (setelah decode).

Editor memasang guard sebelum mengirim. Jangan menghilangkan guard ini pada implementasi lain.

### 3.4 Checksum

Ada dua checksum yang berbeda:

- **Frame checksum:** komplemen jumlah byte DATA, bukan seluruh frame.
- **Mailbox checksum:** seed 90 decimal, menjumlahkan byte mailbox dengan byte index 2 dikecualikan, lalu dipotong 8-bit.
- **IR command checksum:** seed 165 decimal, menjumlahkan seluruh byte IR command dengan byte index 2 dikecualikan, lalu dipotong 8-bit.
- **IR sample data CRC:** CRC-32 standar reflected polynomial `0xEDB88320`, initial/final XOR `0xFFFFFFFF`.

Jangan menggunakan satu fungsi checksum untuk semua struktur.

---

## 4. CubeText command channel

CubeText menggunakan binary command 85 (`0x55`). Data adalah ASCII printable. Batas line di core adalah 232 byte; editor mengirim line hingga 190 byte. Perintah diantrekan satu per satu. Setelah jawaban, editor menunggu quiet window 60 ms; timeout respons 1500 ms.

### 4.1 Perintah penting untuk editor efek

| Perintah | Fungsi dari parser/editor |
|---|---|
| `PING` | handshake; mengidentifikasi firmware/varian |
| `FXT` | meminta daftar tipe efek, metadata, dan definisi parameter |
| `FXS` | membaca effect chain dan status amp/resource |
| `FXMIX` | membaca/mengubah nilai mixer antar-lane |
| `FXXO` | crossover/output routing per lane |
| `FXRT` | konfigurasi routing stereo |
| `LVL` | membaca generation counter untuk sinkronisasi perubahan |
| `MEM` | kapasitas/free memory dan resource fitting |
| `FXFIT` | memeriksa efek dapat dimuat atau tidak, termasuk CPU/memori |
| `MODEL` | informasi model amp/capture |
| `AMP`, `AMPEQ` | amp dan amp EQ |
| `SNAP`, `SNAPS`, `SNAPSAVE`, `SNAPDEL`, `SNAPGET`, `SNAPNAME` | scene/snapshot |
| `CLIST`, `CLOAD`, `CSAVE`, `CTRIM`, `CALIB` | capture/model library dan trim |
| `GEQ`, `SPUR`, `GLIDE`, `TEMPO`, `LPF`, `STW`, `LVLSUB`, `DO` | fitur DSP/utility yang di-gate oleh capability |
| `USBA`, `MIDI`, `BLE`, `AUDIO` | capability/connection controls |
| `FSA`, `FSMODE`, `FSPRESS` | footswitch actions/modes |
| `LEDCFG`, `FSLED`, `FSC`, `FSDO`, `FSREP` | konfigurasi footswitch/LED |

Tidak semua command pada tabel dijamin aktif pada semua model/firmware. Editor memeriksa capability firmware dan dapat menolak command dengan `ERR <CMD> not on this pedal`.

### 4.2 FXT — format definisi efek

Editor meminta `FXT`, lalu mengurai baris-baris berikut:

**Header tipe efek**
```
FXT <id> <name> cost=<n> [cat=<category>] [mem=<bytes>] [memmax=<bytes>] [pcmax=<bytes>] [st=<n>]
```

**Parameter**
```
FXT <index> <parameter_name> <minimum>..<maximum> (<default>)
```

Parser juga mengenali:
- `FXT os tiers=a,b,c [cost=x,y,z]` — pilihan oversampling / tier resource.
- `FXT pp modes=a,b,c` — pilihan mode parameter.

Setiap definisi parameter menyimpan index, nama, minimum, maksimum, dan default. Jadi nilai parameter per efek adalah **data firmware**, bukan konstanta yang seluruhnya ditanam di UI. Editor memuatnya saat koneksi.

**Implikasi dokumentasi:** tanpa log respons `FXT` dari perangkat Cube Baby yang menjalankan versi firmware tertentu, tidak mungkin menyusun tabel lengkap 44 efek dan setiap nilai min/max/default hanya dari file editor. Source membuktikan format parser dan alur pengambilan data, bukan isi katalog FXT aktual.

### 4.3 FXS — format chain

Parser mengenali baris:

```
FX <lane> <position> id=<instance_id> <type> on=<0|1> p=<comma-separated-values> ticks=<n> [l=<lane>] [g=<n>] [irlen=<a>/<b>] ...
```

- Lane utama `P` dan `Q`.
- `id`: instance ID efek.
- `type`: nama tipe efek.
- `on`: status aktif.
- `p`: array nilai parameter berdasarkan index FXT.
- `ticks`: estimasi/pengukuran beban CPU.
- `l`: lane/posisi routing.
- Data opsional dapat berisi memori, pieces, amp override, IR length, dan parameter maksimum.

FXS juga dapat mengembalikan status amp, CPU/memori, mixer, crossover, dan stereo routing. Editor menyimpan chain terakhir bila perangkat tidak menjawab; karena itu tampilan chain lama tidak boleh dianggap sebagai konfirmasi bahwa write terakhir berhasil.

---

## 5. Parameter kontrol khusus Cube Baby (CubeCore)

Bagian ini berbeda dari FXT. Ini adalah 17 kontrol yang diakses melalui mailbox binary untuk panel Cube Baby.

| Index | Key | Minimum | Maksimum | Makna UI |
|---:|---|---:|---:|---|
| 0 | `amp` | 0 | 2 | tipe amp |
| 1 | `gain` | 0 | 100 | gain |
| 2 | `bass` | 0 | 100 | bass |
| 3 | `mid` | 0 | 100 | mid |
| 4 | `treble` | 0 | 100 | treble |
| 5 | `presence` | 0 | 100 | presence |
| 6 | `level` | -30 | 6 | level dB |
| 7 | `gate` | 0 | 1 | gate on/off |
| 8 | `gate_thr` | -90 | 0 | gate threshold dB |
| 9 | `cab` | 1 | 11 | cab selection |
| 10 | `chorus` | 0 | 1 | chorus on/off |
| 11 | `ch_rate` | 5 | 500 | chorus rate, cHz |
| 12 | `ch_depth` | 0 | 100 | chorus depth |
| 13 | `ch_mix` | 0 | 100 | chorus mix |
| 14 | `volume` | 0 | 127 | output volume |
| 15 | `os` | 0 | 3 | oversampling |
| 16 | `limiter` | 0 | 1 | limiter on/off |

Nilai di atas adalah batas yang diterapkan oleh editor saat encode mailbox. Tidak semua kontrol adalah efek terpisah; misalnya `amp`, `cab`, dan `out` adalah bagian panel khusus Cube.

### 5.1 Nama amp

Index amp:
- 0 = Clean
- 1 = Brit
- 2 = Hi-Gain

Ini adalah tiga nama amp yang dipakai UI Cube 14.1. Jangan menambah amp lain ke daftar ini tanpa memeriksa firmware target. UI demo/versi lain dapat memiliki katalog berbeda.

### 5.2 Default hasil mapping knob fisik

Fungsi `knobVals()` mengubah nilai raw knob perangkat menjadi nilai kontrol UI. Ini adalah nilai hasil pemetaan, bukan default pabrik yang pasti:

- Amp type diturunkan dari raw knob byte 0: <43 → 0, <86 → 1, selain itu → 2.
- Gain = floor(100 × raw[1] / 127).
- Bass, mid, level, gate threshold dipilih dari preset mapping per amp:
  - Bass: [50, 50, 55]
  - Mid: [50, 60, 45]
  - Level: [-4, -8, -11] dB
  - Gate threshold: [-78, -72, -64] dB
- Treble = 15 + floor(70 × raw[2] / 127).
- Presence = 10 + floor(60 × raw[2] / 127).
- Gate = 1.
- Cab = floor((8 × raw[9] + 63) / 127) + 1.
- Chorus on jika raw[8] >= 4.
- Chorus rate = 80 cHz.
- Chorus depth = 25 + floor(75 × raw[8] / 127).
- Chorus mix = 15 + floor(35 × raw[8] / 127).
- Volume = raw[5].
- Oversampling = 0; limiter = 1.

Physical knob ownership:
- Amp type mengikuti knob `TYPE`.
- Gain mengikuti `GAIN`.
- Treble dan presence mengikuti `TONE`.
- Volume mengikuti `VOLUME`.
- Chorus, depth, mix mengikuti `MOD`.
- Cab mengikuti `IR CAB`.
- Tombol ownership di UI dapat mengambil alih nilai dari knob fisik atau mengembalikannya ke pedal.

### 5.3 Volume lookup

Source menyimpan tabel `D[0..127]` untuk konversi volume ke gain linear. Konversi dB yang dipakai:

```
volume_dB = 20 * log10(D[volume] / 65536)
```

Untuk volume < 2 hasil dianggap -infinity. Nilai tabel D tidak disalin ulang di sini karena bukan range kontrol yang perlu diedit manual; implementasi akurat harus memakai tabel asli dari CubeCore.

---

## 6. Mailbox kontrol (RAM)

| Field | Nilai |
|---|---:|
| Address | `0x8175A0` |
| Decimal | 8484256 |
| Size | 64 bytes |
| Magic | `0x314D5255` |
| Version | 1 |
| Mailbox payload offset | 8 (`MB_PC`) |

Editor membaca seluruh 64 byte sebelum write. Jika magic/version tidak cocok, koneksi dianggap tidak valid.

### 6.1 Payload mailbox yang ditulis

`mbEncode(seq, own, vals)` membuat payload 56 byte:

| Offset payload | Size | Isi |
|---:|---:|---|
| 0 | u16 LE | sequence |
| 2 | u8 | checksum |
| 3 | u8 | reserved |
| 4 | u32 LE | ownership bitmask |
| 8 | 17 × u16 LE | 17 nilai kontrol |

Nilai disimpan dalam 16-bit little-endian. Nilai kontrol dibulatkan dan di-clamp ke min/max sesuai tabel kontrol. Signed control seperti `level` dan `gate_thr` dikodekan sebagai 16-bit two's complement oleh penulisan nilai.

Mailbox checksum memakai seed 90; byte checksum pada index 2 dikecualikan dari penjumlahan.

### 6.2 Ownership bitmask

Bit ke-`index` menunjukkan kontrol yang diambil alih editor. `OWN_MASK = (1 << 17) - 1` (0x1FFFF). Bit ownership menentukan apakah UI memakai nilai mailbox atau nilai knob fisik yang dibaca dari telemetry.

### 6.3 Write dan konfirmasi

1. Baca mailbox dan validasi magic/version.
2. Sequence = sequence lama + 1, 16-bit, hindari nol.
3. Tulis payload mulai `MB_ADDR + 8`.
4. Tunggu telemetry `mb_seq` sama dengan sequence yang dikirim.
5. Jika kontrol IR cab perlu dilepas/dipindah, editor melakukan write mailbox tambahan dan menunggu konfirmasi.

Update UI ditunda sekitar 40 ms sebelum flush. Poll telemetry dan flush dilakukan secara eksklusif agar tidak tumpang tindih.

---

## 7. Telemetry

| Field | Nilai |
|---|---:|
| Address | `0x8174E0` |
| Decimal | 8484064 |
| Size | 192 bytes |
| Magic | `0x55524231` |
| Minimum version | 5 |

Dua puluh delapan field pertama adalah u32 little-endian berurutan (offset 0, 4, 8, ... 108):

```
magic, ver, c0_calls, c1_calls, c1_fact, reassert, cores,
state, cyc_last, cyc_max, per_last, per_min, heap_used,
heap_fit, build, flags, pk_in, pk_out, stack_free, deferred,
c0_sent, c1_done, c1_busy, ovl, cyc_win, live_fail,
tuner_resets, resync, per_max
```

Tambahan yang dibaca oleh decoder:

| Offset | Field | Format |
|---:|---|---|
| 116–125 | `knob_raw` | 10 byte |
| 126–135 | `knob_use` | 10 byte |
| 136 | `force` | u8 |
| 148 | divisor/load denominator | u32 LE |
| 160 | `mb_seq` | u16 LE |
| 162 | `mb_bad` | u8 |
| 164 | `own` | u32 LE |
| 170 | `ir_cseq` | u16 LE (version >=5) |
| 172 | `ir_res` | u8 |
| 173 | `ir_slot` | u8 |
| 174 | `ir_valid` | bitfield |
| 175 | `ir_bad` | u8 |
| 176, 180 | `ir_crc[0..1]` | u32 LE |
| 184, 186 | `ir_len[0..1]` | u16 LE |
| 188, 189 | `ir_gen[0..1]` | u8 |
| 190 | `arm_gen` | u8 |
| 191 | `cab_take` | bit 0 |

Flag bits yang diekstrak:
- bits 0–3: `run`
- bits 4–7: `amp`
- bits 8–11: `cab`
- bit 13: `ir`
- bit 14: `chorus_on`
- bit 18: `lim`
- bit 19: `gate_on`

Load percentage dihitung dari `cyc_last / (per_last atau divisor offset 148) × 100`.

**Catatan:** decoder memaparkan field-field ini; makna internal setiap counter/status selain yang dipakai UI tidak seluruhnya dapat dipastikan dari editor saja.

---

## 8. IR user — Cube Baby UltraRig

### 8.1 Kapasitas dan format

| Field | Nilai |
|---|---:|
| IRX metadata address | `0x835980` |
| Decimal | 8608128 |
| IRX region size | 1056 bytes |
| IRX magic | `0x31495255` |
| Header read size | 8 bytes |
| IR command/staging offset | `IRX_ADDR + 8` |
| Data staging address | `0x8359A0` |
| IR data chunk start | `0x8359A0` |
| Slot count supported by editor | 2 |
| Samples per IR | 512 |
| Sample format on wire | unsigned 16-bit little-endian |
| Data bytes per IR | 1024 bytes |
| Upload chunk | 224 bytes |
| Sample rate | 48 kHz (editor processing) |

512 samples pada 48 kHz setara kira-kira 10.67 ms. Ini adalah ukuran yang tampak pada source alpha14.1, bukan klaim kapasitas semua rilis UltraRig. IR diubah menjadi nilai quantized 16-bit oleh fungsi preprocessing sebelum dikirim.

IRX 8-byte header:
- offset 0–3: magic u32 LE
- offset 4: version
- offset 5: slots
- offset 6: cab_set
- offset 7: ncab

### 8.2 Cab list

CubeCore menyediakan nama cab factory:
1. 1x12 Open
2. 2x12 Brit
3. 2x12 US
4. 4x12 Vintage
5. 4x12 Modern
6. 1x10 Bright

UI juga menyediakan pilihan:
- Raw
- No cab
- factory cab sesuai `ncab`
- User 1
- User 2

Cab control index 1–11. Dua user IR berada pada cab index 10 dan 11. Cab index 0 tidak termasuk nilai valid kontrol mailbox.

### 8.3 IR command descriptor

Editor menulis command descriptor 24 byte ke `IRX_ADDR + 8`. Struktur dari encoder:

| Offset | Isi |
|---:|---|
| 0–1 | command sequence u16 LE |
| 2 | checksum |
| 3 | operation |
| 4 | slot |
| 5 | reserved |
| 6–7 | sample length u16 LE |
| 8–11 | gain u32 LE |
| 12–15 | IR CRC32 u32 LE |
| 16–23 | reserved |

Operation:
- `1` = commit/validasi IR hasil upload
- `2` = clear slot

Checksum command IR memakai seed 165 dan mengabaikan byte 2. Setelah menulis command, editor menunggu telemetry `ir_cseq` berubah sesuai sequence.

### 8.4 Proses upload IR

1. Hanya file `.wav` yang diterima.
2. Decode WAV.
3. Preprocess/resample/trim/quantize menjadi 512 sample (`prepIr`).
4. Konversi tiap sample menjadi dua byte little-endian.
5. Hitung CRC32 atas byte IR.
6. Pecah data menjadi chunk maksimum 224 byte.
7. Tulis chunk ke alamat mulai `0x8359A0` dengan command WRITE.
8. Kirim IR command operation 1 berisi slot, panjang sample, gain, dan CRC.
9. Firmware harus mengembalikan `ir_res == 1`, CRC slot sama, dan panjang slot sama.
10. Jika hasil menyatakan bad CRC (`ir_res == 2`), editor mengulang sampai maksimal tiga kali.
11. Setelah valid, nama dan CRC slot diperbarui di UI.
12. Editor mengubah mailbox cab menjadi 10 + slot, mengambil ownership cab, dan menunggu telemetry mengonfirmasi cab aktif, `arm_gen == ir_gen[slot]`, dan bit IR aktif.

Jika cab sedang dikendalikan knob fisik, editor melepas ownership cab sementara ketika perlu mengganti IR aktif, lalu menulis ownership baru.

### 8.5 Clear IR

Operation 2 dikirim dengan slot tujuan. Editor mengharapkan `ir_res == 1`, lalu mengosongkan nama dan CRC slot pada UI. Ini adalah operasi firmware, bukan sekadar menghapus nama file lokal.

### 8.6 IR status telemetry

- `ir_valid`: bitfield slot yang memiliki IR valid.
- `ir_crc[0..1]`: CRC per slot.
- `ir_len[0..1]`: panjang sample per slot.
- `ir_gen[0..1]`: generation per slot.
- `ir_cseq`: sequence command IR terakhir.
- `ir_res`: hasil command terakhir.
- `ir_slot`: slot yang diproses.
- `ir_bad`: error flag.
- `arm_gen`: generation IR yang sedang di-arm.
- `cab_take`: status ownership cab.

---

## 9. Batas aman dan validasi

- Jangan menulis alamat sembarang. Binary guard hanya mengizinkan range telemetry/mailbox/IRX yang telah ditentukan.
- READ maksimum 192 byte dan WRITE maksimum 224 byte per transaksi.
- Jangan menganggap ACK WRITE berarti perubahan DSP sudah aktif. Untuk mailbox, tunggu `mb_seq`; untuk IR, tunggu sequence, CRC, length, generation, dan status playback.
- Serialisasi transaksi: editor hanya mengizinkan satu pending SysEx request pada satu waktu.
- Timeout SysEx request 900 ms. Tiga kegagalan polling atau mailbox hilang dapat memutus koneksi.
- CubeText juga satu baris per waktu; jangan mengirim banyak command tanpa menunggu balasan/quiet window.
- `FXT` adalah sumber otoritatif parameter efek. Jangan hardcode nilai default dari pedal lain.
- `FXS` yang tampil sebagai last-known state setelah timeout bukan bukti write berhasil.
- Source yang dianalisis bukan firmware binary; sebagian struktur firmware hanya dapat disimpulkan dari protokol dan parser editor.

---

## 10. Data yang masih perlu ditangkap dari perangkat

Agar dokumentasi benar-benar lengkap sampai setiap efek, parameter dan value Cube Baby, perlu satu sesi capture dari Cube Baby yang sudah menjalankan versi firmware yang ingin didukung:

1. Respons lengkap `FXT` (semua efek, id, kategori, cost, memory, semua parameter min/max/default).
2. Respons `FXS` awal (chain, parameter aktual, lane, status).
3. Respons `MEM` dan `FXFIT` untuk resource limit per efek.
4. Dump telemetry 192 byte saat idle, saat knob diputar, saat efek diaktif/nonaktif, dan saat IR diganti.
5. Dump mailbox 64 byte sebelum dan sesudah perubahan setiap kontrol.
6. Capture SysEx mentah saat upload, commit, aktivasi, dan clear IR.

Dengan capture tersebut, tabel efek dapat dibuat sebagai katalog konkret, bukan hanya format parser. Capture harus menyertakan versi firmware/PONG supaya data dari alpha14.1 tidak tercampur dengan U39/alpha15.

---

## 11. Sumber yang diperiksa

- `app-extracted/www/index.html` — CubeCore, binary SysEx, CubeText, FXT/FXS parser, Cube Baby controls, telemetry, IR upload/clear.
- `app-extracted/www/page.json` — release alpha14.1, build 2026-12-09, editor version 14.1.0.
- `app-extracted/lib/cubeusb.js` — USB VID/PID dan deteksi normal/update mode.
- `app-extracted/lib/devices.js` — identifikasi perangkat UltraRig.
- `app-extracted/lib/telemetry.js` — telemetry diagnostik aplikasi; bukan telemetry DSP perangkat.

**Referensi luar untuk pembanding versi:** situs resmi UltraRig menyatakan Cube Baby alpha15/U39 memiliki 44 efek, 30 preset, hingga 4 scenes, dua user IR slot, dan firmware Cube Baby tidak menjalankan NAM captures karena keterbatasan chip. Informasi ini adalah keterangan rilis resmi, bukan nilai yang dibuktikan dari source editor alpha14.1.
