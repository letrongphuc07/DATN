import { useEffect, useRef, useCallback, useState } from 'react';
import * as signalR from '@microsoft/signalr';
import { useAuth } from '../context/AuthContext';

const HUB_URL = 'https://localhost:7186/hubs/orders';

export function useSignalR() {
  const { token, user } = useAuth();
  const connectionRef = useRef<signalR.HubConnection | null>(null);
  const [connection, setConnection] = useState<signalR.HubConnection | null>(null);
  const isMountedRef = useRef(true);
  const startingRef = useRef(false);
  const tokenRef = useRef<string | null>(null);
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;

    // Check if we need to recreate connection
    const tokenChanged = tokenRef.current !== token;
    const userChanged = userIdRef.current !== (user?.userId || null);
    
    // If connection exists and is connected, and nothing changed, don't recreate
    if (connectionRef.current && 
        connectionRef.current.state === signalR.HubConnectionState.Connected &&
        !tokenChanged && !userChanged) {
      console.log('SignalR: Connection already exists and connected, skipping recreation');
      return;
    }

    // Update refs
    tokenRef.current = token || null;
    userIdRef.current = user?.userId || null;

    const startConnection = async () => {
      // Prevent multiple simultaneous starts
      if (startingRef.current) {
        console.log('SignalR: Already starting, skipping...');
        return;
      }

      startingRef.current = true;

      // Stop existing connection first (only if it exists and is not already stopping)
      if (connectionRef.current) {
        const currentState = connectionRef.current.state;
        if (currentState !== signalR.HubConnectionState.Disconnected &&
            currentState !== signalR.HubConnectionState.Disconnecting) {
          try {
            await connectionRef.current.stop();
          } catch (err) {
            // Ignore errors when stopping
          }
        }
        connectionRef.current = null;
      }

      // Small delay to ensure previous connection is fully stopped
      await new Promise(resolve => setTimeout(resolve, 100));

      if (!isMountedRef.current) {
        startingRef.current = false;
        return;
      }

      // Create new connection
      const connectionOptions: signalR.IHttpConnectionOptions = {
        skipNegotiation: false,
        transport: signalR.HttpTransportType.WebSockets,
      };

      if (token) {
        connectionOptions.accessTokenFactory = () => token;
      }

      const hubConnection = new signalR.HubConnectionBuilder()
        .withUrl(HUB_URL, connectionOptions)
        .withAutomaticReconnect()
        .build();

      connectionRef.current = hubConnection;

      // Start connection
      try {
        await hubConnection.start();
        startingRef.current = false;
        
        if (!isMountedRef.current) {
          // Component unmounted during connection, stop it
          await hubConnection.stop();
          return;
        }

        console.log('SignalR Connected, state:', hubConnection.state);

        if (isMountedRef.current) {
          setConnection(hubConnection);
        }
        
        // Join groups based on user role
        if (user) {
          try {
            // Join user group
            await hubConnection.invoke('JoinOrderGroup', `user_${user.userId}`);
            console.log('✅ Joined user group:', `user_${user.userId}`);
            
            // Join admin group if admin
            if (user.roles?.includes('Admin')) {
              await hubConnection.invoke('JoinOrderGroup', 'admin');
              console.log('✅ Joined admin group');
            }
          } catch (err) {
            console.error('Error joining groups:', err);
          }
        } else {
          console.warn('No user found when connecting SignalR');
        }
      } catch (err) {
        startingRef.current = false;
        console.error('SignalR Connection Error:', err);
        if (isMountedRef.current) {
          setConnection(null);
        }
      }

      // Handle reconnection
      hubConnection.onreconnecting(async () => {
        console.log('SignalR Reconnecting...');
      });

      hubConnection.onreconnected(async () => {
        console.log('SignalR Reconnected');
        
        // Rejoin groups after reconnection
        if (user && isMountedRef.current) {
          try {
            await hubConnection.invoke('JoinOrderGroup', `user_${user.userId}`);
            if (user.roles?.includes('Admin')) {
              await hubConnection.invoke('JoinOrderGroup', 'admin');
            }
          } catch (err) {
            console.error('Error rejoining groups:', err);
          }
        }
      });

      hubConnection.onclose(() => {
        console.log('SignalR Disconnected');
      });
    };

    startConnection();

    // Cleanup
    return () => {
      isMountedRef.current = false;
      startingRef.current = false;
      const currentConnection = connectionRef.current;
      if (currentConnection) {
        // Only stop if not already disconnected/disconnecting
        const state = currentConnection.state;
        if (state !== signalR.HubConnectionState.Disconnected &&
            state !== signalR.HubConnectionState.Disconnecting) {
          // Stop connection asynchronously to avoid blocking
          currentConnection.stop().catch(() => {
            // Ignore errors during cleanup
          });
        }
        connectionRef.current = null;
      }
      setConnection(null);
    };
  }, [token, user]);

  const joinOrderGroup = useCallback(async (orderId: string) => {
    if (connectionRef.current && connectionRef.current.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke('JoinOrderGroup', `order_${orderId}`);
      console.log('Joined order group:', `order_${orderId}`);
    }
  }, []);

  const leaveOrderGroup = useCallback(async (orderId: string) => {
    if (connectionRef.current && connectionRef.current.state === signalR.HubConnectionState.Connected) {
      await connectionRef.current.invoke('LeaveOrderGroup', `order_${orderId}`);
    }
  }, []);

  return {
    connection,
    joinOrderGroup,
    leaveOrderGroup,
  };
}

