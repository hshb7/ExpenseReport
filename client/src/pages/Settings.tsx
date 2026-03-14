import { useState, useEffect } from 'react';
import { getGmailStatus, getGmailAuthUrl } from '../api/client';
import { useSearchParams } from 'react-router-dom';

export default function Settings() {
  const [gmailStatus, setGmailStatus] = useState<any>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const load = async () => {
      try { setGmailStatus(await getGmailStatus()); } catch (e) { console.error(e); }
      setLoading(false);
    };
    load();
  }, []);

  const justConnected = searchParams.get('gmail') === 'connected';

  const handleConnect = async () => {
    try {
      const { url } = await getGmailAuthUrl();
      window.location.href = url;
    } catch (e: any) { alert(e.message); }
  };

  return (
    <div>
      <h1>Settings</h1>

      {justConnected && (
        <div style={{ background: '#e8f5e9', padding: 12, borderRadius: 6, marginBottom: 16 }}>
          Gmail connected successfully!
        </div>
      )}

      {/* Gmail Connection */}
      <div style={cardStyle}>
        <h3 style={{ marginTop: 0 }}>Gmail Connection</h3>
        {loading ? <p>Checking...</p> : gmailStatus.connected ? (
          <div>
            <p style={{ color: '#2e7d32', fontWeight: 600 }}>Connected: {gmailStatus.email}</p>
            <p style={{ color: '#666', fontSize: 14 }}>
              Gmail is connected. The app can fetch receipt emails and send expense reports on your behalf.
            </p>
          </div>
        ) : (
          <div>
            <p style={{ color: '#888' }}>Gmail is not connected.</p>
            <button onClick={handleConnect} style={btnStyle}>Connect Gmail</button>
            <p style={{ color: '#666', fontSize: 13, marginTop: 8 }}>
              This will allow the app to read receipt emails and send expense reports via your Gmail account.
            </p>
          </div>
        )}
      </div>

      {/* Environment Info */}
      <div style={{ ...cardStyle, marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Configuration</h3>
        <p style={{ color: '#666', fontSize: 14 }}>
          Employee info and HR email are set via environment variables in the <code>.env</code> file.
          Edit the file and restart the server to update these values.
        </p>
        <table style={{ borderCollapse: 'collapse' }}>
          <tbody>
            {[
              ['EMPLOYEE_NAME', 'Your full name'],
              ['EMPLOYEE_DEPARTMENT', 'Your department'],
              ['EMPLOYEE_POSITION', 'Your position/title'],
              ['MANAGER_NAME', 'Your manager/supervisor'],
              ['HR_EMAIL', 'HR email for expense reports'],
              ['ANTHROPIC_API_KEY', 'Claude API key for photo receipt OCR'],
              ['GOOGLE_CLIENT_ID', 'Google OAuth client ID'],
              ['GOOGLE_CLIENT_SECRET', 'Google OAuth client secret'],
            ].map(([key, desc]) => (
              <tr key={key} style={{ borderBottom: '1px solid #f0f0f0' }}>
                <td style={{ padding: '8px 16px 8px 0', fontFamily: 'monospace', fontSize: 13 }}>{key}</td>
                <td style={{ padding: 8, color: '#666', fontSize: 13 }}>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Setup Instructions */}
      <div style={{ ...cardStyle, marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Setup Guide</h3>
        <ol style={{ color: '#444', lineHeight: 1.8 }}>
          <li>Copy <code>.env.example</code> to <code>.env</code> and fill in your details</li>
          <li>Create a Google Cloud project and enable the Gmail API</li>
          <li>Create OAuth2 credentials (Web Application type) with redirect URI: <code>http://localhost:3001/api/auth/gmail/callback</code></li>
          <li>Add your Google Client ID and Secret to <code>.env</code></li>
          <li>(Optional) Get a Claude API key from <code>console.anthropic.com</code> for photo receipt OCR</li>
          <li>Run <code>npm install</code> then <code>npm run dev</code></li>
          <li>Click "Connect Gmail" above to authorize the app</li>
        </ol>
      </div>
    </div>
  );
}

const btnStyle: React.CSSProperties = { padding: '10px 20px', background: '#1a1a2e', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14, fontWeight: 600 };
const cardStyle: React.CSSProperties = { background: '#fff', borderRadius: 8, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' };
