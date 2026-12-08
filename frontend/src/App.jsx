import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Header from './components/Header';
import Home from './pages/Home';
import Login from './pages/Login';
import Account from './pages/Account';
import Weather from './pages/Weather';
import { auth } from './api';

function Layout({ children }) {
  const location = useLocation();
  const isHome = location.pathname === '/';

  if (isHome) return children;
  return <main className="container">{children}</main>;
}

export default function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    auth.me().then(setUser).catch(() => setUser(null));
  }, []);

  return (
    <BrowserRouter>
      <Header user={user} setUser={setUser} />
      <Layout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/weather" element={<Weather />} />
          <Route path="/login" element={<Login setUser={setUser} />} />
          <Route path="/account" element={<Account user={user} />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}