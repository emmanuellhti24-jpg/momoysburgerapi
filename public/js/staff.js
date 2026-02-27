// Función global para cambiar el estado del pedido
window.setStatus = async function(id, nuevoEstado) {
    // 1. Obtener el token guardado al hacer login
    // Buscamos 'token' o 'access_token' para asegurar compatibilidad
    const token = localStorage.getItem('token') || localStorage.getItem('access_token');
    
    if (!token) {
        alert("⚠️ No estás autenticado. Por favor inicia sesión.");
        return;
    }

    try {
        // 2. Hacer la petición al backend
        // Usamos /api/pedido para mantener compatibilidad con la ruta definida en server.js
        const response = await fetch(`/api/pedido/${id}/status`, {
            method: 'POST', // Importante: Debe ser POST para coincidir con tu ruta en orders.js
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}` // Importante: Enviar el token para verificarToken
            },
            body: JSON.stringify({ status: nuevoEstado })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            // 3. Éxito: Notificar
            console.log("✅ Estado actualizado:", data);
            
            // Si no usas Socket.IO para actualizar la UI automáticamente, descomenta la siguiente línea:
            // location.reload(); 
        } else {
            // 4. Error del servidor (ej. Permisos insuficientes o transición inválida)
            console.error("Error:", data);
            alert(`❌ No se pudo actualizar: ${data.error || data.mensaje || 'Error desconocido'}`);
        }
    } catch (error) {
        console.error("Error de red:", error);
        alert("❌ Error de conexión con el servidor.");
    }
};

console.log('🚀 Sistema de Staff cargado correctamente');