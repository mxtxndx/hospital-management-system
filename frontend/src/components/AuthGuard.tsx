import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'

interface AuthGuardProps {
    children: React.ReactNode
    requiredRole?: string
}

const AuthGuard = ({ children, requiredRole }: AuthGuardProps) => {
    const token = localStorage.getItem('access_token')
    const userJson = localStorage.getItem('user')
    const location = useLocation()

    if (!token || !userJson) {
        return <Navigate to="/login" state={{ from: location }} replace />
    }

    const user = JSON.parse(userJson)

    if (requiredRole && user.role !== requiredRole && user.role !== 'ADMIN') {
        return <Navigate to="/" replace />
    }

    return <>{children}</>
}

export default AuthGuard
