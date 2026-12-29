import React, { useState } from 'react';
import { Box, Button, Card, Flex, Heading, Text, TextField } from '@radix-ui/themes';
import { signIn } from '../utils/db';

// The songs live on the home server and only their owner may open them, so
// each device signs in once and stays signed in.
export default function SignIn({ onSignedIn }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setIsBusy(true);
    setError('');
    try {
      await signIn(username, password);
      onSignedIn?.();
    } catch (failure) {
      const status = failure?.status;
      setError(
        status === 400 ? 'That name and password don’t match. Have another go.'
          : status === 0 || !status ? 'The songs can’t be reached just now. Check your connection, then that the computer they are kept on is switched on.'
            : `That didn’t work, and it wasn’t you: ${failure.message}`
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Flex align="center" justify="center" style={{ minHeight: '100vh', padding: 16, background: 'var(--gray-2)' }}>
      <Card size="4" style={{ width: '100%', maxWidth: 380 }}>
        <form onSubmit={submit}>
          <Flex direction="column" gap="4">
            <Box>
              <Heading size="6" weight="medium">THE FOLK</Heading>
              <Text size="2" color="gray">Sign in to open your songs.</Text>
            </Box>
            <label>
              <Text as="div" size="2" weight="medium" mb="1">Name</Text>
              <TextField.Root
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                autoFocus
                size="3"
              />
            </label>
            <label>
              <Text as="div" size="2" weight="medium" mb="1">Password</Text>
              <TextField.Root
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                size="3"
              />
            </label>
            {error && <Text size="2" color="red">{error}</Text>}
            <Button type="submit" size="3" disabled={isBusy || !username.trim() || !password}>
              {isBusy ? 'Signing in…' : 'Sign in'}
            </Button>
          </Flex>
        </form>
      </Card>
    </Flex>
  );
}
