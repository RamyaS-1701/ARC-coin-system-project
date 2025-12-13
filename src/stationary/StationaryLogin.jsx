import React, { useState } from 'react'
import './StationaryLogin.css'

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
			const res = await fetch(`${API_BASE}/api/admin/login`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ adminId, password }),
			})
			const data = await res.json()
			if (!data || !data.success) throw new Error(data?.message || 'Invalid Admin ID or password')

			if (data.role === 'stationary') {
				if (data.token) localStorage.setItem('stationaryToken', data.token)
				window.location.href = data.redirect || '/stationary'
			} else {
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
		<div className="login-container">
			<div className="left-panel">
				<div className="logo-box">
					📝
				</div>
				<h1>Stationary Management</h1>
				<p>CMR Institute of Technology</p>
				<p>Manage stationery inventory and orders</p>
				<div className="notice-box">
					<h3>Notice Board</h3>
					<p>Sign in to manage stationery stock, process requests, and track inventory efficiently.</p>
				</div>
			</div>

			<div className="right-panel">
				<div className="admin-icon">📦</div>
				<h2>Stationary Admin Login</h2>
				<form className="login-form" onSubmit={handleSubmit}>
					<label>Admin ID</label>
					<input
						id="adminId"
						type="text"
						value={adminId}
						onChange={(e) => setAdminId(e.target.value)}
						placeholder="Enter your Admin ID"
						required
					/>

					<label>Password</label>
					<input
						id="password"
						type="password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						placeholder="Enter your Password"
						required
					/>

					<button type="submit" disabled={loading}>
						{loading ? 'Signing in...' : 'LOGIN'}
					</button>

					{error && <p className="error-message">{error}</p>}

					<div className="back-link">
						<a href="/">Back to Home</a>
					</div>
				</form>
			</div>
		</div>
	)
}

