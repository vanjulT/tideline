import { useState } from 'react'
import { useT } from '../lib/i18n.js'

const EMPTY = {
  title: '',
  company: '',
  location: '',
  remote: 'hybrid',
  contract: 'CDI',
  salaryMin: '',
  salaryMax: '',
  url: '',
  description: '',
}

export default function AddJobModal({ onClose, onSave }) {
  const t = useT()
  const [form, setForm] = useState(EMPTY)

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function submit(e) {
    e.preventDefault()
    onSave({
      ...form,
      salaryMin: form.salaryMin ? Number(form.salaryMin) * 1000 : null,
      salaryMax: form.salaryMax ? Number(form.salaryMax) * 1000 : null,
    })
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal card" onSubmit={submit}>
        <h2>{t('Add a job')}</h2>
        <p className="muted small">{t('Found a job on Indeed, LinkedIn or France Travail? Paste it here.')}</p>

        <div className="form-grid">
          <label className="field">
            <span>{t('Job title')} *</span>
            <input className="input" required value={form.title} onChange={(e) => set('title', e.target.value)} autoFocus />
          </label>
          <label className="field">
            <span>{t('Company')} *</span>
            <input className="input" required value={form.company} onChange={(e) => set('company', e.target.value)} />
          </label>
          <label className="field">
            <span>{t('City')}</span>
            <input className="input" value={form.location} onChange={(e) => set('location', e.target.value)} />
          </label>
          <label className="field">
            <span>{t('Work mode')}</span>
            <select className="input" value={form.remote} onChange={(e) => set('remote', e.target.value)}>
              <option value="remote">{t('Remote')}</option>
              <option value="hybrid">{t('Hybrid')}</option>
              <option value="onsite">{t('On-site')}</option>
            </select>
          </label>
          <label className="field">
            <span>{t('Contract')}</span>
            <select className="input" value={form.contract} onChange={(e) => set('contract', e.target.value)}>
              <option>CDI</option>
              <option>CDD</option>
              <option>Alternance</option>
              <option>Freelance</option>
              <option>Stage</option>
            </select>
          </label>
          <div className="field">
            <span>{t('Salary (k€ per year)')}</span>
            <div className="row">
              <input className="input" type="number" min="0" placeholder={t('min')} value={form.salaryMin} onChange={(e) => set('salaryMin', e.target.value)} />
              <input className="input" type="number" min="0" placeholder={t('max')} value={form.salaryMax} onChange={(e) => set('salaryMax', e.target.value)} />
            </div>
          </div>
        </div>

        <label className="field">
          <span>{t('Link to the ad')}</span>
          <input className="input" type="url" placeholder="https://…" value={form.url} onChange={(e) => set('url', e.target.value)} />
        </label>
        <label className="field">
          <span>{t('Job description (paste it — used for the skills match)')}</span>
          <textarea className="input" rows="6" value={form.description} onChange={(e) => set('description', e.target.value)} />
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="btn btn-coral">{t('Add job')}</button>
        </div>
      </form>
    </div>
  )
}
