import { useParams, useNavigate, Link } from 'react-router-dom';
import FileUpload from '../components/FileUpload';

export default function Upload() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  if (!id) return <p>No trip ID</p>;

  return (
    <div>
      <Link to={`/trip/${id}`} style={{ color: '#666', textDecoration: 'none', fontSize: 14 }}>Back to Trip</Link>
      <h1>Upload Receipt</h1>
      <div style={{ background: '#fff', borderRadius: 8, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
        <FileUpload tripId={id} onUploaded={() => navigate(`/trip/${id}`)} />
      </div>
    </div>
  );
}
