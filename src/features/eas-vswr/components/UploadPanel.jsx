import { useCallback, useState } from 'react'

export function DropZone({ label, hint, file, onFile, accent }) {
  const [isDragging, setIsDragging] = useState(false)

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault()
      setIsDragging(false)
      const f = e.dataTransfer.files?.[0]
      if (f) onFile(f)
    },
    [onFile]
  )

  return (
    <label
      className={`dropzone ${isDragging ? 'dropzone--active' : ''} ${
        file ? 'dropzone--filled' : ''
      }`}
      style={{ '--accent': accent }}
      onDragOver={(e) => {
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <input
        type="file"
        accept=".xlsx,.xls"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(f)
          // reset supaya memilih file yang sama lagi (mis. setelah Generate) tetap memicu onChange
          e.target.value = ''
        }}
      />
      <div className="dropzone__icon">{file ? '✓' : '↑'}</div>
      <div className="dropzone__label">{label}</div>
      <div className="dropzone__hint">{file ? file.name : hint}</div>
    </label>
  )
}

export default function UploadPanel({
  vswrFile,
  detailFile,
  onVswrFile,
  onDetailFile,
  dateISO,
  onDateChange,
  revisiDateLabel, // Date Revisi yang dihitung Ach = tanggal upload
  onUpload,
  loading,
  error,
}) {
  // EAS hanya butuh Upload Data Streamlit. VSWR berdiri sendiri; salah satu cukup.
  const canUpload = !loading && (Boolean(detailFile) || Boolean(vswrFile))

  return (
    <section className="panel">
      <h2 className="panel__title">Upload Data</h2>

      <div className="dropzones dropzones--two">
        <DropZone
          label="Upload Data Streamlit"
          hint="EAS_Detail_Site_All → Baseline & Ach Validasi"
          file={detailFile}
          onFile={onDetailFile}
          accent="#2952A3"
        />
        <DropZone
          label="File VSWR"
          hint="Sheet PIV_PPT — Closed / Open per NOP"
          file={vswrFile}
          onFile={onVswrFile}
          accent="#2952A3"
        />
      </div>

      <p className="upload-hint">
        Cukup upload Data Streamlit: Baseline = site belum Done (termasuk yang Date Revisi-nya setelah tanggal upload), Ach Validasi = site
        ber-Date Revisi sesuai tanggal upload &amp; Action Needed Done. File VSWR boleh terpisah.
      </p>

      <div className="fields">
        <label className="field">
          <span>Tanggal upload</span>
          <input type="date" value={dateISO} onChange={(e) => onDateChange(e.target.value)} />
        </label>
        <p className="field-hint">
          Ach Validasi dihitung dari site ber-Date Revisi <strong>{revisiDateLabel}</strong> dengan Action Needed Done.
        </p>
      </div>

      <button className="btn btn--primary btn--full" disabled={!canUpload} onClick={onUpload}>
        {loading ? 'Memproses… (file besar, bisa 10-30 detik)' : 'Upload Data'}
      </button>

      {error && <div className="error">{error}</div>}
    </section>
  )
}
