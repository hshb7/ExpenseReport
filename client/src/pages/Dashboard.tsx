import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getTrips, createTrip, deleteTrip } from '../api/client';

export default function Dashboard() {
  const [trips, setTrips] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', purpose: '', travel_date_from: '', travel_date_to: '', hr_email: '' });
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try { setTrips(await getTrips()); } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async () => {
    if (!form.name.trim()) return;
    try {
      const trip = await createTrip(form);
      setShowCreate(false);
      setForm({ name: '', purpose: '', travel_date_from: '', travel_date_to: '', hr_email: '' });
      navigate(`/trip/${trip.id}`);
    } catch (e: any) { alert(e.message); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this trip and all its expenses?')) return;
    try { await deleteTrip(id); load(); } catch (e: any) { alert(e.message); }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1 style={{ margin: 0 }}>My Trips</h1>
        <button onClick={() => setShowCreate(true)} style={btnStyle}>+ New Trip</button>
      </div>

      {showCreate && (
        <div style={cardStyle}>
          <h3 style={{ marginTop: 0 }}>Create New Trip</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <input placeholder="Trip Name *" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} style={inputStyle} />
            <input placeholder="Purpose (e.g. On-Site Meeting)" value={form.purpose} onChange={e => setForm({ ...form, purpose: e.target.value })} style={inputStyle} />
            <input type="date" placeholder="Travel From" value={form.travel_date_from} onChange={e => setForm({ ...form, travel_date_from: e.target.value })} style={inputStyle} />
            <input type="date" placeholder="Travel To" value={form.travel_date_to} onChange={e => setForm({ ...form, travel_date_to: e.target.value })} style={inputStyle} />
            <input placeholder="HR Email" value={form.hr_email} onChange={e => setForm({ ...form, hr_email: e.target.value })} style={inputStyle} />
          </div>
          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <button onClick={handleCreate} style={btnStyle}>Create</button>
            <button onClick={() => setShowCreate(false)} style={{ ...btnStyle, background: '#888' }}>Cancel</button>
          </div>
        </div>
      )}

      {loading ? <p>Loading...</p> : trips.length === 0 ? (
        <div style={cardStyle}><p>No trips yet. Create one to get started.</p></div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {trips.map(trip => (
            <div key={trip.id} style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <Link to={`/trip/${trip.id}`} style={{ fontSize: 18, fontWeight: 600, color: '#1a1a2e', textDecoration: 'none' }}>
                    {trip.name}
                  </Link>
                  {trip.purpose && <p style={{ margin: '4px 0', color: '#666' }}>{trip.purpose}</p>}
                  <p style={{ margin: '4px 0', color: '#888', fontSize: 14 }}>
                    {trip.travel_date_from && trip.travel_date_to
                      ? `${trip.travel_date_from} to ${trip.travel_date_to}`
                      : 'No dates set'}
                    {' | '}{trip.expense_count} expenses | ${Number(trip.total_amount || 0).toFixed(2)}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{
                    padding: '4px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
                    background: trip.status === 'sent' ? '#c8e6c9' : '#fff3e0',
                    color: trip.status === 'sent' ? '#2e7d32' : '#e65100',
                  }}>
                    {trip.status === 'sent' ? 'Sent' : 'Draft'}
                  </span>
                  <button onClick={() => handleDelete(trip.id)} style={{ background: 'none', border: 'none', color: '#d32f2f', cursor: 'pointer', fontSize: 16 }}>
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  padding: '10px 20px', background: '#1a1a2e', color: '#fff', border: 'none',
  borderRadius: 6, cursor: 'pointer', fontSize: 14, fontWeight: 600,
};
const cardStyle: React.CSSProperties = {
  background: '#fff', borderRadius: 8, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
};
const inputStyle: React.CSSProperties = {
  padding: 10, border: '1px solid #ddd', borderRadius: 6, fontSize: 14,
};
