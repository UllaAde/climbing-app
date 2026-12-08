import { useEffect, useState } from 'react';
import { profile } from '../api';

async function resizePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG, or WebP photo under 10 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(256, size);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fffcf5';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2,
      size, size, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AccountProfile({ email, onSessionExpired }) {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    profile.get().then(
      result => { if (active) setSaved(result); },
      failure => {
        if (!active) return;
        if (failure.status === 401) onSessionExpired();
        else setError('Could not load your profile. Please try again.');
      },
    );
    return () => { active = false; };
  }, [attempt, onSessionExpired]);

  function update(field, value) {
    setDraft(current => ({ ...current, [field]: value }));
  }

  async function selectPhoto(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      update('avatar', await resizePhoto(file));
    } catch (failure) {
      setError(failure.name === 'EncodingError' ? 'This photo could not be opened.' : failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setSaved(await profile.save(draft));
      setDraft(null);
      setNotice('Profile saved.');
    } catch (failure) {
      if (failure.status === 401) onSessionExpired();
      else setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const photo = draft ? draft.avatar : saved?.avatar;
  const initial = Array.from(saved?.display_name || email)[0]?.toUpperCase();

  return (
    <>
      <h1 className="page-title">Account</h1>
      <section className="profile-panel" aria-label="Profile">
        <div className="profile-panel__summary">
          {photo
            ? <img className="profile-avatar" src={photo} alt="Your profile photo" />
            : <span className="profile-avatar" aria-hidden="true">{initial}</span>}
          <div>
            <h2>{saved?.display_name || 'Your profile'}</h2>
            <p className="page-subtitle">{email}</p>
            {saved?.location && <p>{saved.location}</p>}
          </div>
          {saved && !draft && (
            <button type="button" className="filter-btn" onClick={() => {
              setDraft(saved);
              setError('');
              setNotice('');
            }}>Edit profile</button>
          )}
        </div>

        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!saved && (error ? (
          <button type="button" className="filter-btn" onClick={() => {
            setError('');
            setAttempt(value => value + 1);
          }}>Retry loading profile</button>
        ) : <p role="status">Loading profile…</p>)}
        {saved?.bio && !draft && <p className="profile-panel__bio">{saved.bio}</p>}

        {draft && (
          <form className="profile-form" onSubmit={save}>
            <label>
              Display name
              <input autoComplete="nickname" value={draft.display_name} maxLength={50} onChange={event => update('display_name', event.target.value)} />
            </label>
            <label>
              Location
              <input value={draft.location} maxLength={80} onChange={event => update('location', event.target.value)} />
            </label>
            <label>
              Climbing bio
              <textarea rows={4} maxLength={500} value={draft.bio} onChange={event => update('bio', event.target.value)} />
            </label>
            <label>
              Profile photo
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={selectPhoto} />
            </label>
            <div className="profile-form__actions">
              <button type="submit" className="filter-btn active" disabled={busy}>Save profile</button>
              {draft.avatar && <button type="button" className="filter-btn" disabled={busy} onClick={() => update('avatar', null)}>Remove photo</button>}
              <button type="button" className="filter-btn" disabled={busy} onClick={() => {
                setDraft(null);
                setError('');
              }}>Cancel</button>
            </div>
          </form>
        )}
      </section>
      <PasswordSettings onSessionExpired={onSessionExpired} />
    </>
  );
}

function PasswordSettings({ onSessionExpired }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setNotice('');
    setError('');
    if (next !== confirm) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await profile.changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      setNotice('Password changed.');
    } catch (failure) {
      if (failure.status === 401) onSessionExpired();
      else setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="profile-panel">
      <summary>Change password</summary>
      <form className="profile-form" onSubmit={submit}>
        <label>
          Current password
          <input type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} required />
        </label>
        <label>
          New password
          <input type="password" autoComplete="new-password" aria-describedby="account-password-rules" value={next} onChange={event => setNext(event.target.value)} required />
        </label>
        <p id="account-password-rules">8–20 characters with uppercase and lowercase letters, a number, and a symbol.</p>
        <label>
          Confirm new password
          <input type="password" autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} required />
        </label>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button type="submit" className="filter-btn active" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
      </form>
    </details>
  );
}
