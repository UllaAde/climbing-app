import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../api';

export default function Login({ setUser }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    try {
      if (isRegister) await auth.register(email, password);
      else await auth.login(email, password);
      const me = await auth.me();
      setUser(me);
      navigate('/account');
    } catch (err) {
      alert('Error: ' + err.message);
    }
  }

  return (
    <form onSubmit={submit} className="form">
      <h1>{isRegister ? 'Register' : 'Log in'}</h1>
      <input
        value={email}
        onChange={e => setEmail(e.target.value)}
        placeholder="Email"
        required
      />
      <input
        type="password"
        value={password}
        onChange={e => setPassword(e.target.value)}
        placeholder="Password"
        required
      />
      <button type="submit">{isRegister ? 'Create account' : 'Log in'}</button>
      <button type="button" onClick={() => setIsRegister(!isRegister)}>
        {isRegister ? 'Already have an account?' : "Don't have an account?"}
      </button>
    </form>
  );
}