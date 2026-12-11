import { useEffect, useState } from 'react';
import { events } from '../api';
import { categories, disciplines } from '../forumOptions';

export function SelectOptions({ values, placeholder }) {
  return <>
    {placeholder && <option value="">{placeholder}</option>}
    {values.map(value => <option key={value}>{value}</option>)}
  </>;
}

async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG, or WebP photo under 10 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not prepare the photo.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.65, 0.45, 0.25]) {
      const encoded = canvas.toDataURL('image/jpeg', quality);
      if (encoded.length <= 466_687) return encoded;
    }
    throw new Error('This photo is too detailed to upload. Try a smaller image.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ForumComposer({ topic = false, initial, quote, onCancel, onClearQuote, onSubmit }) {
  const [category, setCategory] = useState(initial?.category ?? categories[0]);
  const [body, setBody] = useState(initial?.body ?? '');
  const [photo, setPhoto] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [areas, setAreas] = useState(null);
  const [areaError, setAreaError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const partner = topic && category === 'Partner Finder';

  useEffect(() => {
    let active = true;
    events.list().then(
      data => { if (active) setAreas(data); },
      () => { if (active) setAreaError('Catalog references are temporarily unavailable.'); },
    );
    return () => { active = false; };
  }, []);

  async function choosePhoto(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setProcessing(true);
    setError('');
    try {
      setPhoto(await preparePhoto(file));
      setRemovePhoto(false);
    } catch (failure) {
      setError(failure.name === 'EncodingError' ? 'This photo could not be opened.' : failure.message);
    } finally {
      setProcessing(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || processing) return;
    const fields = new FormData(event.currentTarget);
    const optional = name => fields.get(name)?.trim() || null;
    const area = optional('area');
    const data = {
      body: body.trim(),
      area_id: area ? Number(area) : areas ? null : initial?.area_id ?? null,
      photo: photo?.split(',')[1] ?? null,
      remove_photo: removePhoto,
    };
    if (topic) {
      Object.assign(data, {
        title: optional('title'), category, discipline: optional('discipline'),
        grade: optional('grade'), location: optional('location'),
        partner: partner ? { timeframe: optional('timeframe'), status: fields.get('partner_status') } : null,
      });
    } else if (quote) {
      data.quote_id = quote.id;
    }
    setError('');
    setBusy(true);
    try {
      await onSubmit(data, photo);
      if (!initial) {
        setBody('');
        setPhoto(null);
        setRemovePhoto(false);
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="forum__form" onSubmit={submit}>
      <h2>{initial ? 'Edit post' : topic ? 'Start a discussion' : 'Write a reply'}</h2>
      {error && <p role="alert">{error}</p>}
      {quote && <blockquote className="forum__quote">
        <p>Replying to {quote.author}</p>
        <p>{quote.body.slice(0, 200)}</p>
        <button type="button" className="filter-btn" onClick={onClearQuote}>Remove quote</button>
      </blockquote>}
      {topic && <>
        <label>Title<input name="title" defaultValue={initial?.title} maxLength={120} required /></label>
        <div className="forum__fields">
          <label>Category<select value={category} onChange={event => setCategory(event.target.value)}>
            <SelectOptions values={categories} />
          </select></label>
          <label>{partner ? 'Climbing style' : 'Discipline'}
            <select name="discipline" defaultValue={initial?.discipline ?? ''} required={partner}>
              <SelectOptions values={disciplines} placeholder="Select a style" />
            </select>
          </label>
          <label>{partner ? 'Grade range' : 'Grade'}
            <input name="grade" placeholder={partner ? 'e.g. 5.9–5.11' : 'e.g. V4 or 6b+'}
              defaultValue={initial?.grade} maxLength={80} required={partner} />
          </label>
          <label>{partner ? 'Location or gym' : 'Crag or gym'}
            <input name="location" defaultValue={initial?.location} maxLength={80} required={partner} />
          </label>
          {partner && <>
            <label>Date or timeframe<input name="timeframe" maxLength={80} required
              defaultValue={initial?.partner_timeframe} placeholder="e.g. Saturday morning" /></label>
            <label>Status<select name="partner_status" defaultValue={initial?.partner_status ?? 'Open'}>
              <SelectOptions values={['Open', 'Partner Found']} />
            </select></label>
          </>}
        </div>
      </>}
      <label>Message <small>Markdown supported</small>
        <textarea value={body} onChange={event => setBody(event.target.value)} rows={5} maxLength={4000} required />
      </label>
      <div className="forum__fields">
        <label>Catalog area
          <select name="area" defaultValue={initial?.area_id ?? ''} disabled={!areas}>
            <option value="">No catalog reference</option>
            {!areas && initial?.area_id && <option value={initial.area_id}>{initial.area_title}</option>}
            {areas?.map(area => <option key={area.id} value={area.id}>{area.title}</option>)}
          </select>
        </label>
        <label>Photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={processing || busy}
          onChange={choosePhoto} /></label>
      </div>
      {areaError && <p className="forum__meta">{areaError}</p>}
      {processing && <p role="status">Preparing photo…</p>}
      {photo && <img className="forum__photo" src={photo} alt="Selected attachment preview" />}
      {(photo || Boolean(initial?.has_photo && !removePhoto)) && (
        <button type="button" className="filter-btn" onClick={() => {
          setPhoto(null);
          setRemovePhoto(Boolean(initial?.has_photo));
        }}>Remove photo</button>
      )}
      <div className="forum__actions">
        <button className="filter-btn active" disabled={busy || processing || !body.trim()}>
          {busy ? 'Saving…' : initial ? 'Save changes' : topic ? 'Post discussion' : 'Post reply'}
        </button>
        {onCancel && <button type="button" className="filter-btn" onClick={onCancel} disabled={busy}>Cancel</button>}
      </div>
    </form>
  );
}
