import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { format } from 'date-fns'
import { useStore } from '../../store/useStore'
import NoteEditor from './NoteEditor'
import { toastUndo } from '../UndoToast'

const SECTION_COLORS = ['#4BAB62','#4A90D9','#9B72CF','#E07B39','#E53E3E','#00B4D8','#F5A623','#EC4899','#14B8A6','#8B5CF6']

const IconPlus = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
const IconTrash = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
const IconSearch = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
const IconBook = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
const IconChevron = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="6 9 12 15 18 9"/></svg>

export default function Notebook() {
  const { notebooks, selectedNotebookId, selectedSectionId, notebookSearch,
    addNotebook, deleteNotebook, updateNotebook, addSection, deleteSection, updateSection,
    selectNotebook, selectSection, setNotebookSearch } = useStore()

  const [showNotebookDropdown, setShowNotebookDropdown] = useState(false)
  const [editingNotebookName, setEditingNotebookName] = useState(false)
  const [notebookNameVal, setNotebookNameVal] = useState('')
  const [addingSection, setAddingSection] = useState(false)
  const [newSectionName, setNewSectionName] = useState('')
  const [newSectionColor, setNewSectionColor] = useState(SECTION_COLORS[0])
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null)
  const [sectionNameVal, setSectionNameVal] = useState('')
  const [deleteConfirmNbId, setDeleteConfirmNbId] = useState<string | null>(null)

  const notebook = notebooks.find(n => n.id === selectedNotebookId)
  const section = notebook?.sections.find(s => s.id === selectedSectionId)

  const q = notebookSearch.trim().toLowerCase()
  const filteredSections = q
    ? notebooks.flatMap(nb => nb.sections.filter(sec => sec.name.toLowerCase().includes(q) || sec.content.toLowerCase().includes(q)).map(sec => ({ nb, sec })))
    : null

  const handleAddNotebook = () => { addNotebook(''); setShowNotebookDropdown(false) }

  const handleAddSection = () => {
    if (!newSectionName.trim() || !selectedNotebookId) return
    addSection(selectedNotebookId, newSectionName.trim(), newSectionColor)  // auto-selects → editor opens, ready to write
    setNewSectionName(''); setAddingSection(false)
    setNewSectionColor(SECTION_COLORS[Math.floor(Math.random() * SECTION_COLORS.length)])
  }

  const saveNotebookName = () => {
    if (!selectedNotebookId) return
    const v = notebookNameVal.trim()
    if (v) updateNotebook(selectedNotebookId, { name: v })
    setEditingNotebookName(false)
  }

  const saveSectionName = (secId: string) => {
    if (!selectedNotebookId) return
    updateSection(selectedNotebookId, secId, { name: sectionNameVal.trim() || 'Untitled Section' })
    setEditingSectionId(null)
  }

  const confirmDeleteNotebook = () => {
    if (!deleteConfirmNbId) return
    deleteNotebook(deleteConfirmNbId)
    setDeleteConfirmNbId(null)
    setShowNotebookDropdown(false)
  }

  const nbToDelete = notebooks.find(n => n.id === deleteConfirmNbId)

  return (
    <div className="notebook-layout">
      {/* Delete confirmation modal */}
      <AnimatePresence>
        {deleteConfirmNbId && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDeleteConfirmNbId(null)}>
            <motion.div className="modal-box" style={{ maxWidth: 380 }} initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} onClick={e => e.stopPropagation()}>
              <div className="modal-header" style={{ flexDirection: 'column', gap: 4 }}>
                <div className="modal-title">Delete Notebook?</div>
                <div className="modal-date">"{nbToDelete?.name}" and all its sections will be permanently deleted.</div>
              </div>
              <div className="modal-footer">
                <button className="btn-ghost" onClick={() => setDeleteConfirmNbId(null)}>Cancel</button>
                <button className="btn-primary" style={{ background: '#E53E3E' }} onClick={confirmDeleteNotebook}>Delete</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Left: notebook + sections panel */}
      <aside className="notebook-sidebar">
        <div className="nb-header">
          {editingNotebookName ? (
            <input autoFocus className="nb-add-input" style={{ flex: 1 }} value={notebookNameVal}
              onChange={e => setNotebookNameVal(e.target.value)} onBlur={saveNotebookName}
              onKeyDown={e => { if (e.key === 'Enter') saveNotebookName(); if (e.key === 'Escape') setEditingNotebookName(false) }} />
          ) : (
            <button className="nb-selector" onClick={() => setShowNotebookDropdown(o => !o)}
              onDoubleClick={() => { if (notebook) { setNotebookNameVal(notebook.name); setEditingNotebookName(true) } }}
              title="Double-click to rename">
              <IconBook />
              <span>{notebook?.name || 'Select Notebook'}</span>
              <IconChevron />
            </button>
          )}
          <button className="icon-btn" onClick={handleAddNotebook} title="New notebook"><IconPlus /></button>
        </div>

        <AnimatePresence>
          {showNotebookDropdown && (
            <motion.div className="nb-dropdown" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
              {notebooks.map(nb => (
                <div key={nb.id} className={`nb-dropdown-item ${nb.id === selectedNotebookId ? 'active' : ''}`}
                  onClick={() => { selectNotebook(nb.id); setShowNotebookDropdown(false) }}>
                  <span>{nb.name}</span>
                  <button className="icon-btn danger" onClick={e => { e.stopPropagation(); setDeleteConfirmNbId(nb.id); setShowNotebookDropdown(false) }}><IconTrash /></button>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Search */}
        <div className="nb-search">
          <IconSearch />
          <input className="nb-search-input" placeholder="Search sections…" value={notebookSearch} onChange={e => setNotebookSearch(e.target.value)} />
          {notebookSearch && <button className="nb-search-clear" onClick={() => setNotebookSearch('')}>×</button>}
        </div>

        {/* Search results */}
        {filteredSections && (
          <div className="nb-search-results">
            {filteredSections.length === 0 ? <div className="nb-empty">No results</div>
              : filteredSections.map(({ nb, sec }) => (
                <button key={sec.id} className="nb-search-result-item" onClick={() => { selectNotebook(nb.id); selectSection(sec.id); setNotebookSearch('') }}>
                  <div className="nb-result-page">{sec.name}</div>
                  <div className="nb-result-path">{nb.name}</div>
                </button>
              ))}
          </div>
        )}

        {!notebookSearch && notebook && (
          <>
            <div className="nb-section-label">SECTIONS</div>
            <div className="nb-sections">
              {[...notebook.sections].sort((a, b) => a.order - b.order).map(sec => (
                <div key={sec.id} className={`nb-section-tab ${sec.id === selectedSectionId ? 'active' : ''}`}
                  onClick={() => selectSection(sec.id)}
                  style={{ '--sec-color': sec.color } as React.CSSProperties}>
                  <span className="nb-section-dot" style={{ background: sec.color }} />
                  {editingSectionId === sec.id ? (
                    <input autoFocus className="nb-page-title-input" value={sectionNameVal}
                      onClick={e => e.stopPropagation()}
                      onChange={e => setSectionNameVal(e.target.value)}
                      onBlur={() => saveSectionName(sec.id)}
                      onKeyDown={e => { if (e.key === 'Enter') saveSectionName(sec.id); if (e.key === 'Escape') setEditingSectionId(null) }} />
                  ) : (
                    <span className="nb-section-name" onDoubleClick={e => { e.stopPropagation(); setEditingSectionId(sec.id); setSectionNameVal(sec.name) }}>{sec.name}</span>
                  )}
                  <button className="icon-btn danger nb-del-btn" onClick={e => {
                    e.stopPropagation()
                    const snap = JSON.parse(JSON.stringify(sec)), nbId = notebook.id
                    deleteSection(nbId, sec.id)
                    toastUndo(`Deleted section “${sec.name}”`, () => useStore.getState().restoreSection(nbId, snap))
                  }}><IconTrash /></button>
                </div>
              ))}
              {addingSection ? (
                <div className="nb-add-section-form">
                  <input autoFocus className="nb-add-input" placeholder="Section name…" value={newSectionName} onChange={e => setNewSectionName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAddSection(); if (e.key === 'Escape') { setAddingSection(false); setNewSectionName('') } }} />
                  <div className="nb-color-chips">
                    {SECTION_COLORS.map(c => <button key={c} className={`nb-color-chip ${c === newSectionColor ? 'selected' : ''}`} style={{ background: c }} onClick={() => setNewSectionColor(c)} />)}
                  </div>
                  <div className="nb-section-form-actions">
                    <button className="btn-primary" style={{ fontSize: 12, padding: '5px 10px' }} onClick={handleAddSection}>Add</button>
                    <button className="btn-ghost" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => setAddingSection(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button className="nb-add-section-btn" onClick={() => setAddingSection(true)}><IconPlus /> Add Section</button>
              )}
            </div>
          </>
        )}

        {!notebookSearch && notebooks.length === 0 && (
          <div className="nb-empty-state">
            <p>No notebooks yet.</p>
            <button className="btn-primary" style={{ fontSize: 12 }} onClick={handleAddNotebook}>Create Notebook</button>
          </div>
        )}
      </aside>

      {/* Right: editor */}
      <div className="notebook-editor-area" style={{ '--nb-font': notebook?.fontFamily || 'inherit' } as React.CSSProperties}>
        {section && notebook ? (
          <>
            <div className="notebook-page-header">
              <div className="nb-header-row">
                {editingSectionId === section.id
                  ? <input autoFocus className="page-title-edit" value={sectionNameVal} onChange={e => setSectionNameVal(e.target.value)} onBlur={() => saveSectionName(section.id)} onKeyDown={e => { if (e.key === 'Enter') saveSectionName(section.id) }} />
                  : <h1 className="page-title" onDoubleClick={() => { setEditingSectionId(section.id); setSectionNameVal(section.name) }}>{section.name}</h1>
                }
                <div className="nb-export-btns">
                  <button className="btn-ghost small" title="Export as PDF"
                    onClick={() => window.electronAPI?.exportSection({ format: 'pdf', title: section.name, html: section.content, font: notebook.fontFamily || '' })}>
                    ⤓ PDF
                  </button>
                  <button className="btn-ghost small" title="Export as Word document"
                    onClick={() => window.electronAPI?.exportSection({ format: 'doc', title: section.name, html: section.content, font: notebook.fontFamily || '' })}>
                    ⤓ Word
                  </button>
                </div>
              </div>
              <p className="page-meta">{notebook.name} &nbsp;·&nbsp; {format(new Date(section.updatedAt), 'MMM d, yyyy h:mm a')}</p>
            </div>
            <NoteEditor
              key={section.id}
              notebookId={notebook.id}
              section={section}
              fontFamily={notebook.fontFamily || ''}
              onFontChange={font => updateNotebook(notebook.id, { fontFamily: font || undefined })}
            />
          </>
        ) : (
          <div className="nb-editor-empty">
            {notebook
              ? <><p>Select or create a section</p><button className="btn-primary" onClick={() => setAddingSection(true)}><IconPlus /> Add Section</button></>
              : <><p>Create a notebook to get started</p><button className="btn-primary" onClick={handleAddNotebook}>Create Notebook</button></>}
          </div>
        )}
      </div>
    </div>
  )
}
