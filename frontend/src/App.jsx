import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Header from './components/Header';
import Home from './pages/Home';
import Login from './pages/Login';
import Account from './pages/Account';
import Weather from './pages/Weather';
import Forum from './pages/Forum';
import { auth } from './api';

function Layout({ children }) {
  const location = useLocation();
  const isHome = location.pathname === '/';

  if (isHome) return children;
  return <main className="container">{children}</main>;
}

export default function App() {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    let active = true;
    auth.me().then(
      account => { if (active) setUser(current => current === undefined ? account : current); },
      () => { if (active) setUser(current => current === undefined ? null : current); },
    );
    return () => { active = false; };
  }, []);

  return (
    <BrowserRouter>
      <Header user={user} setUser={setUser} />
      <Layout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/weather" element={<Weather />} />
          <Route path="/login" element={<Login setUser={setUser} />} />
          <Route path="/account" element={<Account user={user} setUser={setUser} />} />
          <Route path="/forum" element={<Forum user={user} />} />
          <Route path="/forum/:topicId" element={<Forum user={user} />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
