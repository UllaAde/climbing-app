import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { auth } from '../api';

const passwordRules = [
  ['8–20 characters', value => {
    const length = Array.from(value).length;
    return length >= 8 && length <= 20;
  }],
  ['Uppercase letter (A–Z)', value => /[A-Z]/.test(value)],
  ['Lowercase letter (a–z)', value => /[a-z]/.test(value)],
  ['Number (0–9)', value => /[0-9]/.test(value)],
  ['Symbol (like ! or #)', value => /[\p{P}\p{S}]/u.test(value)],
];

export default function Login({ setUser }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [step, setStep] = useState('login');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { state } = useLocation();
  const choosingPassword = step === 'password';

  function changeStep(nextStep) {
    setStep(nextStep);
    setError('');
    setPassword('');
    setConfirmation('');
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    if (step === 'email') {
      changeStep('password');
      return;
    }
    setError('');
    if (choosingPassword) {
      if (!passwordRules.every(([, passes]) => passes(password))) {
        setError('Meet all five password requirements.');
        return;
      }
      if (password !== confirmation) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (choosingPassword) await auth.register(email.trim(), password);
      else await auth.login(email.trim(), password);
      const me = await auth.me();
      setUser(me);
      const forumPath = state?.forumPath;
      navigate(typeof forumPath === 'string' && /^\/forum(?:\/[1-9][0-9]{0,15})?$/.test(forumPath)
        ? forumPath : '/account', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form key={step} onSubmit={submit} className="form">
      <h1>{step === 'login' ? 'Log in' : choosingPassword ? 'Create a password' : 'Create an account'}</h1>
      {step === 'login' && state?.sessionExpired && <p role="status">Your session ended. Log in again to continue to your account.</p>}
      {error && <p role="alert">{error}</p>}
      {choosingPassword ? (
        <p className="signup-email">{email}</p>
      ) : (
        <input
          type="email"
          autoComplete="email"
          aria-label="Email"
          value={email}
          onChange={event => setEmail(event.target.value)}
          placeholder="Email"
          autoFocus={step === 'email'}
          required
        />
      )}
      {step !== 'email' && (
        <input
          type="password"
          autoComplete={choosingPassword ? 'new-password' : 'current-password'}
          aria-describedby={choosingPassword ? 'password-rules' : undefined}
          aria-label="Password"
          value={password}
          onChange={event => setPassword(event.target.value)}
          placeholder="Password"
          autoFocus={choosingPassword}
          required
        />
      )}
      {choosingPassword && (
        <>
          <ul id="password-rules" className="password-rules" aria-label="Password requirements">
            {passwordRules.map(([label, passes]) => {
              const met = passes(password);
              return (
                <li key={label} className={met ? 'password-rules__met' : undefined}>
                  <span aria-label={met ? 'Met' : 'Not met'}>{met ? '✓' : '○'}</span> {label}
                </li>
              );
            })}
          </ul>
          <input
            type="password"
            autoComplete="new-password"
            aria-label="Confirm password"
            value={confirmation}
            onChange={event => setConfirmation(event.target.value)}
            placeholder="Confirm password"
            required
          />
        </>
      )}
      <button type="submit" disabled={submitting}>
        {submitting ? 'Please wait…' : { login: 'Log in', email: 'Continue', password: 'Create account' }[step]}
      </button>
      {step === 'password' ? (
        <button type="button" disabled={submitting} onClick={() => changeStep('email')}>Back to email</button>
      ) : (
        <button type="button" disabled={submitting} onClick={() => changeStep(step === 'login' ? 'email' : 'login')}>
          {step === 'login' ? 'Create an account' : 'Already have an account?'}
        </button>
      )}
    </form>
  );
}
