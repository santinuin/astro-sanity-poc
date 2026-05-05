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

  const buildHookUrl = 'POC_NETLIFY_BUILD_HOOK';
  const isConfigured = buildHookUrl !== 'POC_NETLIFY_BUILD_HOOK';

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
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Deploy failed: ${response.statusText}`);
      }

      const data = await response.json();

      setStatus({
        loading: false,
        success: true,
        error: null,
        message: `Deploy queued! Build ID: ${data.id}`,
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

        <Box>
          <Button
            text="Deploy to Netlify"
            onClick={handleDeploy}
            disabled={!isConfigured || status.loading}
            loading={status.loading}
            tone={status.error ? 'critical' : 'primary'}
            mode="default"
            size="large"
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
              ⚙️ Build hook not configured. Replace POC_NETLIFY_BUILD_HOOK in sanity.config.ts
            </Text>
          </Box>
        )}
      </Stack>
    </Card>
  );
};
