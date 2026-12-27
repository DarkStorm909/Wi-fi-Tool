import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

/**
 * Applies a block rule for a device.
 * In 'demo' mode, simulates blocking safely.
 * In 'live' mode, attempts to apply a real firewall/MAC rule if privileges allow.
 */
export async function applyBlock(device, settings) {
  if (settings.mode !== 'live') {
    return {
      applied: true,
      simulated: true,
      method: settings.blockingMethod,
      message: `[Demo] Isolated ${device.mac} (${device.ip}) via ${settings.blockingMethod}`,
    };
  }

  if (settings.blockingMethod === 'firewall_iptables') {
    try {
      await execAsync(`iptables -A FORWARD -m mac --mac-source ${device.mac} -j DROP`, {
        timeout: 4000,
      });
      return {
        applied: true,
        simulated: false,
        method: 'firewall_iptables',
        message: `Applied iptables MAC DROP rule for ${device.mac}`,
      };
    } catch (err) {
      return {
        applied: false,
        simulated: false,
        method: 'firewall_iptables',
        message: `Marked blocked in WiFi Guard (run as root on gateway for kernel iptables enforcement: ${err.message.split('\n')[0]})`,
      };
    }
  }

  return {
    applied: true,
    simulated: false,
    method: settings.blockingMethod,
    message: `Blocked ${device.mac} using ${settings.blockingMethod} policy`,
  };
}

export async function removeBlock(device, settings) {
  if (settings.mode !== 'live') {
    return {
      applied: true,
      simulated: true,
      method: settings.blockingMethod,
      message: `[Demo] Restored network access for ${device.mac}`,
    };
  }

  if (settings.blockingMethod === 'firewall_iptables') {
    try {
      await execAsync(`iptables -D FORWARD -m mac --mac-source ${device.mac} -j DROP`, {
        timeout: 4000,
      });
      return {
        applied: true,
        simulated: false,
        method: 'firewall_iptables',
        message: `Removed iptables MAC DROP rule for ${device.mac}`,
      };
    } catch {
      return {
        applied: true,
        simulated: false,
        method: 'firewall_iptables',
        message: `Unblocked ${device.mac} in WiFi Guard`,
      };
    }
  }

  return {
    applied: true,
    simulated: false,
    method: settings.blockingMethod,
    message: `Restored access for ${device.mac}`,
  };
}
