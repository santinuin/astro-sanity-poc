import React, { useState } from 'react';
import { Card, Button, Box, Text, Spinner, Stack } from '@sanity/ui';

interface DeployStatus {
  loading: boolean;
  success: boolean;
  error: string | null;
  message: string | null;
}

export const NetlifyDeployWidget = () => {
  const [status, setStatus] = useState<DeployStatus>({
    loading: false,
    success: false,
    error: null,
    message: null,
  });

  const buildHookUrl = 'https://api.netlify.com/build_hooks/69fa0a31c2964016d71a2165';
  const isConfigured = buildHookUrl.startsWith('https://api.netlify.com/build_hooks/');

  const handleDeploy = async () => {
    if (!isConfigured) {
      setStatus({
        loading: false,
        success: false,
        error: 'Build hook not configured',
        message: 'Please replace POC_NETLIFY_BUILD_HOOK in sanity.config.ts',
      });
      return;
    }

    setStatus({
      loading: true,
      success: false,
      error: null,
      message: 'Triggering deploy...',
    });

    try {
      const response = await fetch(buildHookUrl, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error(`Deploy failed: ${response.statusText}`);
      }

      // Netlify build hook returns 201 Created with JSON response containing id field
      let buildId = 'queued';
      try {
        const text = await response.text();
        if (text) {
          const data = JSON.parse(text);
          buildId = data.id || 'queued';
        }
      } catch {
        // If JSON parsing fails, that's ok - Netlify still accepted the request
        buildId = 'queued';
      }

      setStatus({
        loading: false,
        success: true,
        error: null,
        message: `✅ Deploy triggered successfully! Status: ${buildId}`,
      });

      // Clear success message after 5 seconds
      setTimeout(() => {
        setStatus(prev => ({
          ...prev,
          success: false,
          message: null,
        }));
      }, 5000);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setStatus({
        loading: false,
        success: false,
        error: errorMessage,
        message: null,
      });
    }
  };

  return (
    <Card padding={4} border radius={2} shadow={1}>
      <Stack space={3}>
        <div>
          <Text as="h2" size={2} weight="bold">
            Test de Despliegue Manual - PoC
          </Text>
          <Text as="p" size={1} muted style={{ marginTop: '0.5rem' }}>
            Trigger a manual Netlify deploy from Sanity Studio
          </Text>
        </div>

        <Box style={{ display: 'flex' }}>
          <Button
            text="Deploy to Netlify"
            onClick={handleDeploy}
            disabled={!isConfigured || status.loading}
            loading={status.loading}
            tone={status.error ? 'critical' : 'primary'}
            mode="default"
          />
        </Box>

        {status.message && (
          <Box padding={3} style={{
            backgroundColor: status.success ? '#e8f5e9' : '#fff3e0',
            borderRadius: '4px',
            borderLeft: `4px solid ${status.success ? '#4caf50' : '#ff9800'}`,
          }}>
            <Text size={1} style={{ color: status.success ? '#2e7d32' : '#e65100' }}>
              {status.message}
            </Text>
          </Box>
        )}

        {status.error && (
          <Box padding={3} style={{
            backgroundColor: '#ffebee',
            borderRadius: '4px',
            borderLeft: '4px solid #f44336',
          }}>
            <Text size={1} style={{ color: '#c62828' }}>
              ❌ {status.error}
            </Text>
          </Box>
        )}

        {!isConfigured && (
          <Box padding={3} style={{
            backgroundColor: '#e3f2fd',
            borderRadius: '4px',
            borderLeft: '4px solid #2196f3',
          }}>
            <Text size={1} style={{ color: '#1565c0' }}>
              ⚙️ Build hook not configured. Update buildHookUrl in NetlifyDeployWidget.tsx
            </Text>
          </Box>
        )}
      </Stack>
    </Card>
  );
};
