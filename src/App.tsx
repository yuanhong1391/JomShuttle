import { useState } from 'react';
import { MobileShell } from './components/MobileShell';
import { StudentLayout } from './components/StudentLayout';
import { LoginPage } from './pages/LoginPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { getStoredUser, logoutUser, type User } from './services/api';

export default function App() {
  const [user, setUser] = useState<User | null>(() => getStoredUser());

  function handleLogout() {
    logoutUser();
    setUser(null);
  }

  return (
    <MobileShell>
      {!user ? (
        <LoginPage onLoginSuccess={setUser} />
      ) : user.role === 'student' ? (
        <StudentLayout user={user} onLogout={handleLogout} />
      ) : (
        <PlaceholderPage user={user} onLogout={handleLogout} />
      )}
    </MobileShell>
  );
}
