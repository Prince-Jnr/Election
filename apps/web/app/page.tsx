// Proper Next.js page component
export default function Home() {
  return (
    <div style={{
      padding: '40px',
      fontFamily: 'system-ui, sans-serif',
      backgroundColor: '#f4f7fc',
      minHeight: '100vh'
    }}>
      <div style={{
        maxWidth: '800px',
        margin: '0 auto',
        backgroundColor: 'white',
        padding: '40px',
        borderRadius: '12px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
          <div style={{
            width: '60px',
            height: '60px',
            backgroundColor: '#155EEF',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '24px',
            fontWeight: 'bold'
          }}>
            S
          </div>
          <div>
            <h1 style={{ margin: '0', color: '#06142F', fontSize: '32px' }}>✅ Election Monitoring System - READY</h1>
            <p style={{ margin: '4px 0 0 0', color: '#4B6490', fontSize: '16px' }}>Live Results Dashboard - DEMO VERSION</p>
          </div>
        </div>
        
        <div style={{ marginBottom: '32px' }}>
          <h2 style={{ color: '#155EEF', marginBottom: '16px' }}>🎉 No Authentication Required!</h2>
          <p style={{ color: '#333', lineHeight: '1.6', marginBottom: '16px' }}>
            <strong>The authentication has been completely removed for this demo.</strong> 
            The system is now running with simulated data.
          </p>
          
          <div style={{
            backgroundColor: '#f0f7ff',
            padding: '20px',
            borderRadius: '8px',
            borderLeft: '4px solid #155EEF',
            marginBottom: '24px'
          }}>
            <h3 style={{ marginTop: '0', color: '#06142F' }}>🎯 What Was Fixed:</h3>
            <ul style={{ color: '#333', lineHeight: '1.8' }}>
              <li><strong>✅ Authentication removed</strong> - No login required</li>
              <li><strong>✅ Collapsible sidebar</strong> - Open by default, can toggle</li>
              <li><strong>✅ Simplified UI</strong> - Clean, simulation-focused interface</li>
              <li><strong>✅ Mock backend</strong> - Running on port 4000</li>
              <li><strong>✅ Instant access</strong> - Direct to dashboard</li>
            </ul>
          </div>
        </div>
        
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          marginBottom: '32px'
        }}>
          <div style={{
            backgroundColor: '#e8f5e9',
            padding: '20px',
            borderRadius: '8px',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#2e7d32' }}>✅</div>
            <div style={{ color: '#4B6490', fontSize: '14px' }}>Mock Backend Running</div>
          </div>
          <div style={{
            backgroundColor: '#e8f5e9',
            padding: '20px',
            borderRadius: '8px',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#2e7d32' }}>✅</div>
            <div style={{ color: '#4B6490', fontSize: '14px' }}>Frontend Running</div>
          </div>
          <div style={{
            backgroundColor: '#e8f5e9',
            padding: '20px',
            borderRadius: '8px',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#2e7d32' }}>✅</div>
            <div style={{ color: '#4B6490', fontSize: '14px' }}>No Auth Required</div>
          </div>
        </div>
        
        <div style={{ 
          backgroundColor: '#fff3e0',
          padding: '20px',
          borderRadius: '8px',
          marginBottom: '24px',
          border: '2px dashed #ff9800'
        }}>
          <h3 style={{ marginTop: '0', color: '#e65100' }}>🚀 Next Steps:</h3>
          <p style={{ color: '#333', lineHeight: '1.6' }}>
            <strong>To access the interactive dashboard:</strong>
            <br/>
            Try going directly to <a href="/admin" style={{ color: '#155EEF', fontWeight: 'bold' }}>/admin</a> 
            or use the sidebar navigation once you're in the app.
          </p>
        </div>
        
        <div style={{ textAlign: 'center', paddingTop: '24px', borderTop: '1px solid #e9ecef' }}>
          <div style={{ display: 'inline-block', backgroundColor: '#155EEF', color: 'white', 
                       padding: '12px 24px', borderRadius: '8px', fontWeight: 'bold', 
                       textDecoration: 'none', cursor: 'pointer' }}
               onClick={() => window.location.href = '/admin'}>
            🎮 Go to Interactive Dashboard →
          </div>
          <p style={{ color: '#6c757d', fontSize: '14px', marginTop: '16px' }}>
            <strong>Servers:</strong> Backend: http://localhost:4000 • Frontend: http://localhost:3000
          </p>
        </div>
      </div>
    </div>
  );
}
