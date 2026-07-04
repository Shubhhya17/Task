'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      if (res.ok) {
        // Redirect to login after successful signup
        router.push('/login');
      } else {
        const data = await res.json();
        setError(data.error || 'An error occurred during signup');
      }
    } catch (err) {
      setError('Failed to connect to the server');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-rule rounded-lg shadow-sm p-8">
        <h1 className="font-serif text-3xl text-ink mb-6 text-center">Create an Account</h1>
        
        {error && (
          <div className="bg-danger/10 border border-danger/20 text-danger px-4 py-2 rounded text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-sans font-medium text-ink-muted mb-1">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-rule rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sync-blue text-ink"
            />
          </div>

          <div>
            <label className="block text-sm font-sans font-medium text-ink-muted mb-1">Email</label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-rule rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sync-blue text-ink"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-sans font-medium text-ink-muted mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-rule rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sync-blue text-ink"
              required
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2 bg-ink text-paper rounded font-sans font-medium hover:bg-ink/90 disabled:opacity-50 transition-colors mt-6"
          >
            {isLoading ? 'Creating account...' : 'Sign Up'}
          </button>
        </form>

        <div className="mt-6 text-center text-sm font-sans text-ink-muted">
          Already have an account?{' '}
          <Link href="/login" className="text-sync-blue hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
