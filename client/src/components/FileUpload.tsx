import { useState, useRef } from 'react';
import { uploadReceipt } from '../api/client';

interface Props {
  tripId: string;
  onUploaded: () => void;
}

export default function FileUpload({ tripId, onUploaded }: Props) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    setResult(null);
    try {
      const res = await uploadReceipt(tripId, file);
      setResult(res);
      onUploaded();
    } catch (e: any) {
      alert(e.message);
    }
    setUploading(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <div>
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        style={{
          border: `2px dashed ${dragging ? '#1a1a2e' : '#ccc'}`,
          borderRadius: 8, padding: 40, textAlign: 'center', cursor: 'pointer',
          background: dragging ? '#e3f2fd' : '#fafafa',
          transition: 'all 0.2s',
        }}
      >
        {uploading ? (
          <p>Processing receipt...</p>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 16, color: '#666' }}>Drag & drop a receipt here, or click to browse</p>
            <p style={{ margin: '8px 0 0', fontSize: 13, color: '#999' }}>Supports: JPG, PNG, PDF (max 20MB)</p>
          </>
        )}
      </div>
      <input ref={inputRef} type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={onChange} style={{ display: 'none' }} />

      {result && (
        <div style={{ marginTop: 12, padding: 12, background: '#e8f5e9', borderRadius: 6 }}>
          <strong>Receipt processed!</strong>
          <p style={{ margin: '4px 0' }}>
            {result.extracted.payeeDescription} — ${result.extracted.amount.toFixed(2)} ({result.extracted.category})
          </p>
          <p style={{ margin: 0, fontSize: 12, color: '#666' }}>
            Confidence: {result.extracted.confidence} | Date: {result.extracted.date}
          </p>
        </div>
      )}
    </div>
  );
}
