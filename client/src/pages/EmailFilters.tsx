import { useState, useEffect } from 'react';
import { getEmailFilters, createEmailFilter, deleteEmailFilter, updateEmailFilter } from '../api/client';

const CATEGORIES = ['airfare', 'lodging', 'meals', 'transportation', 'phone', 'mileage', 'other'];

export default function EmailFilters() {
  const [filters, setFilters] = useState<any[]>([]);
  const [form, setForm] = useState({ filter_type: 'sender', value: '', category_hint: '' });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try { setFilters(await getEmailFilters()); } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleAdd = async () => {
    if (!form.value.trim()) return;
    await createEmailFilter(form);
    setForm({ filter_type: 'sender', value: '', category_hint: '' });
    load();
  };

  const handleDelete = async (id: string) => {
    await deleteEmailFilter(id);
    load();
  };

  const handleToggle = async (filter: any) => {
    await updateEmailFilter(filter.id, { active: filter.active ? 0 : 1 });
    load();
  };

  return (
    <div>
      <h1>Email Filters</h1>
      <p style={{ color: '#666' }}>Configure which email senders or labels the app monitors for receipt attachments.</p>

      <div style={{ ...cardStyle, marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Add Filter</h3>
        <div style={{ display: 'flex', gap: 10, alignItems: 'end' }}>
          <div>
            <label style={labelStyle}>Type</label>
            <select value={form.filter_type} onChange={e => setForm({ ...form, filter_type: e.target.value })} style={inputStyle}>
              <option value="sender">Sender Email</option>
              <option value="label">Gmail Label</option>
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>{form.filter_type === 'sender' ? 'Sender Address' : 'Label Name'}</label>
            <input
              placeholder={form.filter_type === 'sender' ? 'e.g. receipts@uber.com' : 'e.g. Receipts'}
              value={form.value} onChange={e => setForm({ ...form, value: e.target.value })} style={{ ...inputStyle, width: '100%' }}
            />
          </div>
          <div>
            <label style={labelStyle}>Category Hint</label>
            <select value={form.category_hint} onChange={e => setForm({ ...form, category_hint: e.target.value })} style={inputStyle}>
              <option value="">Auto-detect</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <button onClick={handleAdd} style={btnStyle}>Add</button>
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ marginTop: 0 }}>Active Filters</h3>
        {loading ? <p>Loading...</p> : filters.length === 0 ? <p style={{ color: '#888' }}>No filters configured.</p> : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
                <th style={thStyle}>Type</th>
                <th style={thStyle}>Value</th>
                <th style={thStyle}>Category</th>
                <th style={thStyle}>Active</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filters.map(f => (
                <tr key={f.id} style={{ borderBottom: '1px solid #f0f0f0', opacity: f.active ? 1 : 0.5 }}>
                  <td style={tdStyle}>{f.filter_type}</td>
                  <td style={tdStyle}>{f.value}</td>
                  <td style={tdStyle}>{f.category_hint || 'auto'}</td>
                  <td style={tdStyle}>
                    <button onClick={() => handleToggle(f)} style={{ ...btnSmall, background: f.active ? '#2e7d32' : '#888' }}>
                      {f.active ? 'On' : 'Off'}
                    </button>
                  </td>
                  <td style={tdStyle}>
                    <button onClick={() => handleDelete(f.id)} style={{ ...btnSmall, background: '#d32f2f' }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

const btnStyle: React.CSSProperties = { padding: '10px 20px', background: '#1a1a2e', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14, fontWeight: 600 };
const btnSmall: React.CSSProperties = { padding: '4px 10px', background: '#1a1a2e', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
const cardStyle: React.CSSProperties = { background: '#fff', borderRadius: 8, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' };
const inputStyle: React.CSSProperties = { padding: 8, border: '1px solid #ddd', borderRadius: 4, fontSize: 14 };
const labelStyle: React.CSSProperties = { display: 'block', fontSize: 12, color: '#666', marginBottom: 4 };
const thStyle: React.CSSProperties = { padding: '8px 12px', fontSize: 13, color: '#888', fontWeight: 600 };
const tdStyle: React.CSSProperties = { padding: '10px 12px', fontSize: 14 };
