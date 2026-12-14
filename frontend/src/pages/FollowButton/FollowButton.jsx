import React, { useState, useEffect } from 'react';
import Spinner from "../../components/Spinner.jsx";
import { API_URL } from "../../modules/config.js";

export default function FollowButton({ currentUserId, profileUserId, isPrivate, onChange }) {
    const [status, setStatus] = useState('none'); // 'none' | 'pending' | 'following'
    const [loading, setLoading] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const token = localStorage.getItem('token');

    useEffect(() => {
        if (!currentUserId || !profileUserId) return;
        fetch(`${API_URL}/api/friends/status?followerId=${currentUserId}&followingId=${profileUserId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        })
            .then(res => res.json())
            .then(data => setStatus(data.status)) // espera { status: 'none' | 'pending' | 'following' }
            .catch(err => console.error("Error al verificar seguimiento:", err));
    }, [currentUserId, profileUserId]);

    const handleFollow = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_URL}/api/friends/follow`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ followerId: currentUserId, followingId: profileUserId })
            });
            if (res.ok) {
                setStatus(isPrivate ? 'pending' : 'following');
                onChange?.(); // --> avisa al perfil para actualizar el contador de seguidores
            }
        } catch (err) {
            console.error("Error al seguir:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleUnfollow = async () => {
        setShowConfirm(false);
        setLoading(true);
        try {
            const res = await fetch(
                `${API_URL}/api/friends/unfollow?followerId=${currentUserId}&followingId=${profileUserId}`,
                { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }
            );
            if (res.ok) {
                setStatus('none');
                onChange?.();
            }
        } catch (err) {
            console.error("Error al dejar de seguir:", err);
        } finally {
            setLoading(false);
        }
    };

    if (String(currentUserId) === String(profileUserId)) return null;

    const baseClass = "flex-shrink-0 px-5 py-2 text-[10px] tracking-[0.2em] uppercase transition-all duration-300 border";

    if (loading) return (
        <button disabled className={`${baseClass} border-[#3a3530] text-[#4a4540] cursor-not-allowed flex items-center justify-center`}>
            <Spinner size={3} color="#4a4540" />
        </button>
    );

    const confirmModal = showConfirm && (
        <div
            className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6"
            onClick={() => setShowConfirm(false)}
        >
            <div
                className="bg-[#221f1c] border border-[#3a3530] w-full max-w-md p-8"
                onClick={e => e.stopPropagation()}
            >
                <h3 className="text-[#e8d5b0] text-lg font-light tracking-widest mb-1">
                    {status === 'pending' ? 'Cancelar solicitud' : 'Dejar de seguir'}
                </h3>
                <div className="w-6 h-px bg-[#c49a6c] mb-6"></div>

                <p className="text-[#8a7d6e] text-sm mb-8">
                    {status === 'pending'
                        ? '¿Seguro que querés cancelar la solicitud de seguimiento?'
                        : isPrivate
                            ? '¿Seguro que querés dejar de seguir a este usuario? Su perfil es privado, así que vas a tener que volver a enviar una solicitud para ver su contenido.'
                            : '¿Seguro que querés dejar de seguir a este usuario?'}
                </p>

                <div className="flex gap-4">
                    <button
                        type="button"
                        onClick={handleUnfollow}
                        className="flex-1 py-3 bg-[#c49a6c] hover:bg-[#d4aa7c] text-[#221f1c] text-xs font-semibold tracking-[0.2em] uppercase transition-all duration-300"
                    >
                        {status === 'pending' ? 'Cancelar solicitud' : 'Dejar de seguir'}
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowConfirm(false)}
                        className="flex-1 py-3 border border-[#4a4540] hover:border-[#6b6258] text-[#6b6258] text-xs tracking-[0.2em] uppercase transition-all duration-300"
                    >
                        Volver
                    </button>
                </div>
            </div>
        </div>
    );

    if (status === 'following') return (
        <>
            <button
                onClick={() => setShowConfirm(true)}
                className={`${baseClass} border-[#c49a6c] text-[#c49a6c] hover:border-red-900 hover:text-red-700`}
            >
                Siguiendo
            </button>
            {confirmModal}
        </>
    );

    if (status === 'pending') return (
        <>
            <button
                onClick={() => setShowConfirm(true)}
                className={`${baseClass} border-[#4a4540] text-[#4a4540] hover:border-red-900 hover:text-red-700`}
            >
                Pendiente
            </button>
            {confirmModal}
        </>
    );

    return (
        <button
            onClick={handleFollow}
            className={`${baseClass} border-[#4a4540] text-[#8a7d6e] hover:border-[#c49a6c] hover:text-[#c49a6c]`}
        >
            {isPrivate ? 'Solicitar' : 'Seguir'}
        </button>
    );
}