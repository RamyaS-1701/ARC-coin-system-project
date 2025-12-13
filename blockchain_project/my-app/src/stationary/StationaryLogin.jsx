import React, { useState } from 'react'

export default function StationaryLogin() {
	const [adminId, setAdminId] = useState('')
	const [password, setPassword] = useState('')
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState('')

	const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`)

	const handleSubmit = async (e) => {
		e.preventDefault()
		setError('')
			if (!adminId || !password) {
				setError('Please enter both Admin ID and password.')
			return
		}
		setLoading(true)
			try {
				// Call the admin login API which also checks the stationary collection (server-side)
				const res = await fetch(`${API_BASE}/api/admin/login`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ adminId, password }),
				})
				const data = await res.json()
				// backend returns { success: true/false, role: 'admin'|'stationary' }
				if (!data || !data.success) throw new Error(data?.message || 'Invalid Admin ID or password')

				// Redirect based on role returned by server
				if (data.role === 'stationary') {
					// optional token handling if backend later adds tokens
					if (data.token) localStorage.setItem('stationaryToken', data.token)
					window.location.href = data.redirect || '/stationary'
				} else {
					// default admin
					if (data.token) localStorage.setItem('adminToken', data.token)
					window.location.href = data.redirect || '/admin/dashboard'
				}
			} catch (err) {
				setError(err.message || 'Login failed')
			} finally {
				setLoading(false)
			}
	}

	return (
		<div className="min-h-screen bg-gray-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
			<div className="max-w-md w-full space-y-8">
				<div>
					<h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">Stationary Admin Login</h2>
					<p className="mt-2 text-center text-sm text-gray-600">Sign in to manage stationary orders and inventory</p>
				</div>
				<form className="mt-8 space-y-6 bg-white p-8 rounded shadow" onSubmit={handleSubmit}>
					<div className="rounded-md shadow-sm -space-y-px">
						<div className="mb-4">
											<label htmlFor="adminId" className="sr-only">Admin ID</label>
											<input
												id="adminId"
												name="adminId"
												type="text"
												autoComplete="username"
												required
												value={adminId}
												onChange={(e) => setAdminId(e.target.value)}
												className="appearance-none rounded relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 focus:z-10 sm:text-sm"
												placeholder="Admin ID"
											/>
						</div>
						<div>
							<label htmlFor="password" className="sr-only">Password</label>
							<input
								id="password"
								name="password"
								type="password"
								autoComplete="current-password"
								required
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								className="appearance-none rounded relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 focus:z-10 sm:text-sm"
								placeholder="Password"
							/>
						</div>
					</div>

					{error && <p className="text-sm text-red-600">{error}</p>}

					<div>
						<button
							type="submit"
							disabled={loading}
							className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-60"
						>
							{loading ? 'Signing in...' : 'Sign in'}
						</button>
					</div>

					<div className="text-sm text-center">
						<a href="/" className="font-medium text-indigo-600 hover:text-indigo-500">Back to home</a>
					</div>
				</form>
			</div>
		</div>
	)
}

