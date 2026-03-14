import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getTrip, getExpenses, updateExpense, deleteExpense, createExpense, getReportPreview, downloadReport, createDraft, sendReport, checkGmail, importFromGmail, getGmailStatus } from '../api/client';
import FileUpload from '../components/FileUpload';

const CATEGORIES = ['airfare', 'lodging', 'meals', 'transportation', 'phone', 'mileage', 'other'];

export default function TripDetail() {
  const { id } = useParams<{ id: string }>();
  const [trip, setTrip] = useState<any>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ date: '', payee_description: '', category: 'other', amount: '', miles: '' });
  const [draftInfo, setDraftInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [gmailReceipts, setGmailReceipts] = useState<any[]>([]);
  const [checkingGmail, setCheckingGmail] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [t, e] = await Promise.all([getTrip(id), getExpenses(id)]);
      setTrip(t);
      setExpenses(e);
    } catch (e) { console.error(e); }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    getGmailStatus().then(s => setGmailConnected(s.connected)).catch(() => {});
  }, []);

  const handleEdit = (exp: any) => {
    setEditing(exp.id);
    setEditForm({ date: exp.date, payee_description: exp.payee_description, category: exp.category, amount: exp.amount, miles: exp.miles || '' });
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    await updateExpense(editing, { ...editForm, amount: parseFloat(editForm.amount) || 0, miles: editForm.miles ? parseFloat(editForm.miles) : null });
    setEditing(null);
    load();
  };

  const handleDelete = async (expId: string) => {
    if (!confirm('Delete this expense?')) return;
    await deleteExpense(expId);
    load();
  };

  const handleAddManual = async () => {
    if (!id || !addForm.date) return;
    await createExpense({ trip_id: id, ...addForm, amount: parseFloat(addForm.amount) || 0, miles: addForm.miles ? parseFloat(addForm.miles) : null });
    setShowAdd(false);
    setAddForm({ date: '', payee_description: '', category: 'other', amount: '', miles: '' });
    load();
  };

  const handleCreateDraft = async () => {
    if (!id) return;
    try {
      const draft = await createDraft(id);
      setDraftInfo(draft);
    } catch (e: any) { alert(e.message); }
  };

  const handleSend = async () => {
    if (!id || !draftInfo?.draftId) return;
    if (!confirm('Send this expense report to HR?')) return;
    try {
      await sendReport(id, draftInfo.draftId);
      setDraftInfo(null);
      load();
      alert('Expense report sent!');
    } catch (e: any) { alert(e.message); }
  };

  const handleCheckGmail = async () => {
    setCheckingGmail(true);
    try {
      const result = await checkGmail();
      setGmailReceipts(result.receipts || []);
    } catch (e: any) { alert(e.message); }
    setCheckingGmail(false);
  };

  const handleImportReceipt = async (receipt: any, att: any) => {
    if (!id) return;
    try {
      await importFromGmail({ messageId: receipt.messageId, attachmentId: att.attachmentId, filename: att.filename, tripId: id, categoryHint: receipt.categoryHint });
      load();
      setGmailReceipts(prev => prev.filter(r => r.messageId !== receipt.messageId));
    } catch (e: any) { alert(e.message); }
  };

  const totalAmount = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  if (loading) return <p>Loading...</p>;
  if (!trip) return <p>Trip not found</p>;

  return (
    <div>
      <Link to="/" style={{ color: '#666', textDecoration: 'none', fontSize: 14 }}>Back to Trips</Link>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 10 }}>
        <div>
          <h1 style={{ margin: '0 0 4px' }}>{trip.name}</h1>
          <p style={{ color: '#666', margin: 0 }}>{trip.purpose} | {trip.travel_date_from} to {trip.travel_date_to}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setShowUpload(u => !u)} style={btnStyle}>Upload Receipt</button>
          {gmailConnected && <button onClick={handleCheckGmail} disabled={checkingGmail} style={{ ...btnStyle, background: '#d32f2f' }}>
            {checkingGmail ? 'Checking...' : 'Check Gmail'}
          </button>}
          <a href={downloadReport(id!)} style={{ ...btnStyle, textDecoration: 'none', display: 'inline-block' }}>Download Excel</a>
          {trip.status !== 'sent' && <button onClick={handleCreateDraft} style={{ ...btnStyle, background: '#2e7d32' }}>Send to HR</button>}
        </div>
      </div>

      {/* Upload area */}
      {showUpload && (
        <div style={{ ...cardStyle, marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>Upload Receipt</h3>
          <FileUpload tripId={id!} onUploaded={() => { load(); setShowUpload(false); }} />
        </div>
      )}

      {/* Gmail receipts */}
      {gmailReceipts.length > 0 && (
        <div style={{ ...cardStyle, marginTop: 16, borderLeft: '4px solid #d32f2f' }}>
          <h3 style={{ marginTop: 0 }}>Found {gmailReceipts.length} Receipt Email(s)</h3>
          {gmailReceipts.map(r => (
            <div key={r.messageId} style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>
              <strong>{r.subject}</strong> <span style={{ color: '#888' }}>from {r.from}</span>
              <div style={{ marginTop: 4 }}>
                {r.attachments.map((att: any) => (
                  <button key={att.attachmentId} onClick={() => handleImportReceipt(r, att)} style={{ ...btnSmall, marginRight: 8 }}>
                    Import: {att.filename}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Draft review */}
      {draftInfo && (
        <div style={{ ...cardStyle, marginTop: 16, borderLeft: '4px solid #2e7d32' }}>
          <h3 style={{ marginTop: 0 }}>Review Email Draft</h3>
          <p><strong>To:</strong> {draftInfo.to}</p>
          <p><strong>Subject:</strong> {draftInfo.subject}</p>
          <pre style={{ background: '#f5f5f5', padding: 12, borderRadius: 6, whiteSpace: 'pre-wrap' }}>{draftInfo.body}</pre>
          <p><strong>Attachments:</strong> {draftInfo.attachmentCount} files</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleSend} style={{ ...btnStyle, background: '#2e7d32' }}>Confirm Send</button>
            <button onClick={() => setDraftInfo(null)} style={{ ...btnStyle, background: '#888' }}>Cancel</button>
          </div>
        </div>
      )}

      {/* Summary */}
      <div style={{ ...cardStyle, marginTop: 16, display: 'flex', gap: 30 }}>
        <div><span style={{ color: '#888' }}>Total Expenses</span><br /><strong style={{ fontSize: 24 }}>{expenses.length}</strong></div>
        <div><span style={{ color: '#888' }}>Total Amount</span><br /><strong style={{ fontSize: 24 }}>${totalAmount.toFixed(2)}</strong></div>
        <div><span style={{ color: '#888' }}>Status</span><br /><strong style={{ fontSize: 24 }}>{trip.status === 'sent' ? 'Sent' : 'Draft'}</strong></div>
      </div>

      {/* Expenses table */}
      <div style={{ ...cardStyle, marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Expenses</h3>
          <button onClick={() => setShowAdd(a => !a)} style={btnSmall}>+ Add Manual</button>
        </div>

        {showAdd && (
          <div style={{ padding: '12px 0', borderBottom: '1px solid #eee', display: 'grid', gridTemplateColumns: 'repeat(5, 1fr) auto', gap: 8, alignItems: 'end' }}>
            <input type="date" value={addForm.date} onChange={e => setAddForm({ ...addForm, date: e.target.value })} style={inputStyle} />
            <input placeholder="Description" value={addForm.payee_description} onChange={e => setAddForm({ ...addForm, payee_description: e.target.value })} style={inputStyle} />
            <select value={addForm.category} onChange={e => setAddForm({ ...addForm, category: e.target.value })} style={inputStyle}>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <input type="number" step="0.01" placeholder="Amount" value={addForm.amount} onChange={e => setAddForm({ ...addForm, amount: e.target.value })} style={inputStyle} />
            <input type="number" step="0.1" placeholder="Miles" value={addForm.miles} onChange={e => setAddForm({ ...addForm, miles: e.target.value })} style={inputStyle} />
            <button onClick={handleAddManual} style={btnSmall}>Add</button>
          </div>
        )}

        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
              <th style={thStyle}>Date</th>
              <th style={thStyle}>Description</th>
              <th style={thStyle}>Category</th>
              <th style={thStyle}>Amount</th>
              <th style={thStyle}>Receipt</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map(exp => (
              <tr key={exp.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                {editing === exp.id ? (
                  <>
                    <td style={tdStyle}><input type="date" value={editForm.date} onChange={e => setEditForm({ ...editForm, date: e.target.value })} style={{ ...inputStyle, width: '100%' }} /></td>
                    <td style={tdStyle}><input value={editForm.payee_description} onChange={e => setEditForm({ ...editForm, payee_description: e.target.value })} style={{ ...inputStyle, width: '100%' }} /></td>
                    <td style={tdStyle}>
                      <select value={editForm.category} onChange={e => setEditForm({ ...editForm, category: e.target.value })} style={{ ...inputStyle, width: '100%' }}>
                        {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </td>
                    <td style={tdStyle}><input type="number" step="0.01" value={editForm.amount} onChange={e => setEditForm({ ...editForm, amount: e.target.value })} style={{ ...inputStyle, width: '100%' }} /></td>
                    <td style={tdStyle}>{exp.receipt_available}</td>
                    <td style={tdStyle}>
                      <button onClick={handleSaveEdit} style={btnSmall}>Save</button>
                      <button onClick={() => setEditing(null)} style={{ ...btnSmall, background: '#888', marginLeft: 4 }}>Cancel</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td style={tdStyle}>{exp.date}</td>
                    <td style={tdStyle}>{exp.payee_description}</td>
                    <td style={tdStyle}><span style={{ ...categoryBadge, background: categoryColors[exp.category] || '#eee' }}>{exp.category}</span></td>
                    <td style={tdStyle}>${Number(exp.amount).toFixed(2)}</td>
                    <td style={tdStyle}>{exp.receipt_available === 'Y' ? 'Yes' : 'No'}{exp.receipt_count > 0 && ` (${exp.receipt_count})`}</td>
                    <td style={tdStyle}>
                      <button onClick={() => handleEdit(exp)} style={btnSmall}>Edit</button>
                      <button onClick={() => handleDelete(exp.id)} style={{ ...btnSmall, background: '#d32f2f', marginLeft: 4 }}>Del</button>
                    </td>
                  </>
                )}
              </tr>
            ))}
            {expenses.length === 0 && (
              <tr><td colSpan={6} style={{ ...tdStyle, textAlign: 'center', color: '#888' }}>No expenses yet. Upload a receipt or add one manually.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const categoryColors: Record<string, string> = {
  airfare: '#bbdefb', lodging: '#c8e6c9', meals: '#fff9c4',
  transportation: '#ffe0b2', phone: '#e1bee7', mileage: '#b2dfdb', other: '#f5f5f5',
};
const categoryBadge: React.CSSProperties = { padding: '2px 8px', borderRadius: 10, fontSize: 12, fontWeight: 600 };
const btnStyle: React.CSSProperties = { padding: '10px 20px', background: '#1a1a2e', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14, fontWeight: 600 };
const btnSmall: React.CSSProperties = { padding: '6px 12px', background: '#1a1a2e', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
const cardStyle: React.CSSProperties = { background: '#fff', borderRadius: 8, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' };
const inputStyle: React.CSSProperties = { padding: 8, border: '1px solid #ddd', borderRadius: 4, fontSize: 14 };
const thStyle: React.CSSProperties = { padding: '8px 12px', fontSize: 13, color: '#888', fontWeight: 600 };
const tdStyle: React.CSSProperties = { padding: '10px 12px', fontSize: 14 };
