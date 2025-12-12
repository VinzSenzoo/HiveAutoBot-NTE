import blessed from 'blessed';
import axios from 'axios';
import chalk from 'chalk';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import cfonts from 'cfonts';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { v4 as uuidv4 } from 'uuid';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class DataHiveMiner {
  constructor(token, proxy = null, id) {
    this.token = token;
    this.proxy = proxy;
    this.id = id;
    this.userInfo = {};
    this.status = 'Idle';
    this.nextMining = '-';
    this.totalPoints = 0;
    this.userId = 'N/A';
    this.email = 'N/A';
    this.ipAddress = 'N/A';
    this.miningInterval = null;
    this.countdownInterval = null;
    this.uiScreen = null;
    this.accountPane = null;
    this.logPane = null;
    this.isDisplayed = false;
    this.logs = [];
    this.deviceId = uuidv4();
    this.deviceOs = '';
    this.deviceModel = '';
    this.deviceName = '';
    this.cpuArchitecture = '';
    this.cpuProcessorCount = '';
    this.cpuModel = '';
    this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
    this.deviceInitialized = false;
  }

  async start() {
    this.addLog(chalk.yellow('Starting Miner initialization'));
    
    await this.fetchIpAddress();
    await this.fetchUserInfo();
    if (this.email !== 'N/A') {
      await this.initDeviceDetails();
    }
    this.startMining();
    this.startUserInfoRefresh();
    this.addLog(chalk.green('Miner initialization Completed'));
  }

  async fetchIpAddress() {
    try {
      let config = {
        headers: {
          'user-agent': this.userAgent,
          'accept': 'application/json, text/plain, */*',
        },
      };
      if (this.proxy) {
        const agent = this.proxy.type === 'socks5' ? new SocksProxyAgent(this.proxy.url) : new HttpsProxyAgent(this.proxy.url);
        config = { ...config, httpsAgent: agent, httpAgent: agent };
      } else {
        this.addLog(chalk.yellow('No proxy configured'));
      }
      const response = await axios.get('https://api.ipify.org?format=json', config);
      this.ipAddress = response.data.ip;
    } catch (error) {
      this.ipAddress = 'Unknown';
      this.addLog(chalk.red(`Failed to fetch IP: ${error.message}`));
    }
  }

  getHeaders() {
    return {
      'accept': '*/*',
      'accept-encoding': 'gzip, deflate, br',
      'accept-language': 'en-US,en;q=0.9,id;q=0.8',
      'authorization': `Bearer ${this.token}`,
      'cache-control': 'no-cache',
      'content-type': 'application/json',
      'pragma': 'no-cache',
      'priority': 'u=1, i',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'none',
      'sec-fetch-storage-access': 'active',
      'user-agent': this.userAgent,
      'x-app-version': '0.2.5',
      'x-cpu-architecture': this.cpuArchitecture,
      'x-cpu-model': this.cpuModel,
      'x-cpu-processor-count': this.cpuProcessorCount,
      'x-device-id': this.deviceId,
      'x-device-model': this.deviceModel,
      'x-device-name': this.deviceName,
      'x-device-os': this.deviceOs,
      'x-device-type': 'extension',
      'x-s': 'f',
      'x-user-agent': this.userAgent,
      'x-user-language': 'en-US',
    };
  }

  getMinimalHeaders() {
    return {
      'accept': '*/*',
      'accept-encoding': 'gzip, deflate, br',
      'accept-language': 'en-US,en;q=0.9,id;q=0.8',
      'authorization': `Bearer ${this.token}`,
      'cache-control': 'no-cache',
      'content-type': 'application/json',
      'pragma': 'no-cache',
      'priority': 'u=1, i',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'none',
      'sec-fetch-storage-access': 'active',
      'user-agent': this.userAgent,
      'x-app-version': '0.2.5',
      'x-s': 'f',
      'x-user-language': 'en-US',
    };
  }

  async fetchUserInfo() {
    try {
      const headers = this.deviceInitialized ? this.getHeaders() : this.getMinimalHeaders();
      const response = await axios.get('https://api.datahive.ai/api/user', {
        headers,
        ...(this.proxy ? {
          httpsAgent: this.proxy.type === 'socks5' ? new SocksProxyAgent(this.proxy.url) : new HttpsProxyAgent(this.proxy.url),
          httpAgent: this.proxy.type === 'socks5' ? new SocksProxyAgent(this.proxy.url) : new HttpsProxyAgent(this.proxy.url),
        } : {}),
      });
      const data = response.data;
      this.userId = data.id || 'N/A';
      this.email = data.email || 'N/A';
      this.totalPoints = data.points || 0;
      this.addLog(chalk.green('User info fetched successfully'));
      this.refreshDisplay();
    } catch (error) {
      this.addLog(chalk.red(`Failed to fetch user info: ${error.message}`));
      if (error.response) {
        this.addLog(chalk.red(`User info error details: ${JSON.stringify(error.response.data)}`));
      }
      if (error.response && error.response.status === 401) {
        this.addLog(chalk.red('Invalid token: Unauthorized (401)'));
        this.status = 'Error';
      }
      this.refreshDisplay();
    }
  }

  async initDeviceDetails() {
    let details = await DataHiveMiner.loadAccountDetails();
    if (details[this.email]) {
      const d = details[this.email];
      this.deviceOs = d.deviceOs;
      this.deviceModel = d.deviceModel;
      this.deviceName = d.deviceName;
      this.cpuArchitecture = d.cpuArchitecture;
      this.cpuModel = d.cpuModel;
      this.cpuProcessorCount = d.cpuProcessorCount;
      this.userAgent = d.userAgent;
      this.addLog(chalk.green(`Loaded Device Info For Email: ${this.email}`));
    } else {
      this.deviceOs = this.getRandomDeviceOs();
      this.deviceModel = this.getRandomDeviceModel();
      this.deviceName = this.getRandomDeviceName();
      this.cpuArchitecture = this.getRandomCpuArchitecture();
      this.cpuModel = this.getRandomCpuModel();
      this.cpuProcessorCount = this.getRandomCpuProcessorCount();
      this.userAgent = this.getRandomUserAgent();
      details[this.email] = {
        deviceOs: this.deviceOs,
        deviceModel: this.deviceModel,
        deviceName: this.deviceName,
        cpuArchitecture: this.cpuArchitecture,
        cpuModel: this.cpuModel,
        cpuProcessorCount: this.cpuProcessorCount,
        userAgent: this.userAgent,
      };
      await DataHiveMiner.saveAccountDetails(details);
      this.addLog(chalk.green(`New Email Detected , Saved Device Info For Email : ${this.email}`));
    }
    this.deviceInitialized = true;
  }

  async startMining() {
    if (this.status === 'Error') {
      this.addLog(chalk.red('Cannot start mining due to error'));
      return;
    }
    this.addLog(chalk.yellow('Starting mining process'));
    this.status = 'Mining Active';
    this.resetCountdown();
    this.miningInterval = setInterval(async () => {
      try {
        const response = await axios.post('https://api.datahive.ai/api/ping', {}, {
          headers: this.getHeaders(),
          ...(this.proxy ? {
            httpsAgent: this.proxy.type === 'socks5' ? new SocksProxyAgent(this.proxy.url) : new HttpsProxyAgent(this.proxy.url),
            httpAgent: this.proxy.type === 'socks5' ? new SocksProxyAgent(this.proxy.url) : new HttpsProxyAgent(this.proxy.url),
          } : {}),
        });
        if (response.data.status === 'pong') {
          this.addLog(chalk.green('Ping successful'));
          this.resetCountdown();
        }
      } catch (error) {
        this.addLog(chalk.red(`Failed to ping: ${error.message}`));
        if (error.response && error.response.status === 401) {
          this.addLog(chalk.red('Invalid token: Unauthorized (401)'));
          this.status = 'Error';
          if (this.miningInterval) clearInterval(this.miningInterval);
          if (this.countdownInterval) clearInterval(this.countdownInterval);
        }
      }
    }, 120000);
    this.refreshDisplay();
  }

  resetCountdown() {
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    let remaining = 120000;
    this.nextMining = this.formatTime(remaining);
    this.countdownInterval = setInterval(() => {
      remaining -= 1000;
      if (remaining > 0) {
        this.nextMining = this.formatTime(remaining);
      } else {
        this.nextMining = 'Pinging now...';
      }
      this.refreshDisplay();
    }, 1000);
  }

  startUserInfoRefresh() {
    setInterval(() => {
      this.fetchUserInfo();
    }, 600000);
  }

  formatTime(millis) {
    const seconds = Math.floor(millis / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  }

  getRandomUserAgent() {
    const allUserAgents = {
      windows: [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0',
        'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 OPR/119.0.0.0',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
      ],
      macos: [
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:129.0) Gecko/20100101 Firefox/129.0',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
      ],
      linux: [
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:129.0) Gecko/20100101 Firefox/129.0',
        'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
        'Mozilla/5.0 (X11; Fedora; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      ],
    };

    let osKey = 'windows'; 
    if (this.deviceOs.toLowerCase().includes('macos')) {
      osKey = 'macos';
    } else if (this.deviceOs.toLowerCase().includes('linux') || this.deviceOs.toLowerCase().includes('ubuntu') || this.deviceOs.toLowerCase().includes('fedora') || this.deviceOs.toLowerCase().includes('debian') || this.deviceOs.toLowerCase().includes('arch')) {
      osKey = 'linux';
    }

    const agents = allUserAgents[osKey] || allUserAgents.windows;
    return agents[Math.floor(Math.random() * agents.length)];
  }

  getRandomDeviceOs() {
    const osVersions = [
      'Windows 10.0.0',
      'Windows 11.0.0',
      'macOS 14.0.0',
      'Linux x86_64',
      'Windows 10.0.19045',
      'macOS 13.6.0',
      'Ubuntu 22.04',
      'Windows 11.0.22000',
      'macOS 14.1.0',
      'Fedora 39',
      'Windows 10.0.22621',
      'macOS 12.7.0',
      'Debian 12',
      'Windows 11.0.22631',
      'macOS 15.0.0',
      'Arch Linux',
    ];
    return osVersions[Math.floor(Math.random() * osVersions.length)];
  }

  getRandomDeviceModel() {
    const allModels = {
      windows: [
        'PC x86 - Chrome 134',
        'Desktop - Firefox 129',
        'Laptop x64 - Edge 134',
        'Gaming PC - Firefox 128',
        'Notebook - Edge 133',
        'Dell XPS 13 - Chrome 134',
        'HP Pavilion - Firefox 129',
        'Surface Pro - Edge 134',
        'Lenovo ThinkPad - Chrome 132',
        'Custom Build PC - Firefox 130',
        'Asus ROG - Edge 135',
        'Acer Aspire - Chrome 134',
        'Toshiba Satellite - Firefox 127',
        'Microsoft Surface - Edge 132',
        'Samsung Notebook - Chrome 135',
        'Gaming Laptop - Firefox 129',
        'Ultrabook x64 - Edge 134',
        'Dell Inspiron 15 - Chrome 133',
        'HP Envy x360 - Firefox 128',
        'Lenovo IdeaPad - Edge 133',
        'Asus VivoBook - Chrome 134',
        'Acer Predator - Firefox 130',
        'MSI Gaming - Edge 135',
        'Razer Blade - Chrome 132',
        'Alienware Desktop - Firefox 129',
        'Surface Laptop - Edge 134',
        'ThinkCentre Desktop - Chrome 133',
        'HP Spectre - Firefox 127',
        'Lenovo Yoga - Edge 132',
        'Asus ZenBook - Chrome 135',
        'Acer Chromebook - Firefox 129',
        'Dell Latitude - Edge 134',
      ],
      macos: [
        'MacBook Pro - Safari 17',
        'iMac - Safari 16.6',
        'MacBook Air M2 - Safari 17.1',
        'Mac Mini - Safari 17',
        'MacBook Pro M1 - Safari 16',
        'iMac Pro - Safari 17.2',
      ],
      linux: [
        'Workstation x86_64 - Chrome 133',
      ],
    };

    let osKey = 'windows';
    if (this.deviceOs.toLowerCase().includes('macos')) {
      osKey = 'macos';
    } else if (this.deviceOs.toLowerCase().includes('linux') || this.deviceOs.toLowerCase().includes('ubuntu') || this.deviceOs.toLowerCase().includes('fedora') || this.deviceOs.toLowerCase().includes('debian') || this.deviceOs.toLowerCase().includes('arch')) {
      osKey = 'linux';
    }

    const models = allModels[osKey] || allModels.windows;
    return models[Math.floor(Math.random() * models.length)];
  }

  getRandomDeviceName() {
    const allNames = {
      windows: [
        'windows pc',
        'windows laptop',
        'gaming rig',
        'windows notebook',
        'dell pc',
        'hp laptop',
        'surface device',
        'lenovo thinkpad',
        'asus rog',
        'acer aspire',
        'toshiba satellite',
        'samsung notebook',
        'custom build',
        'ultrabook',
        'gaming laptop',
      ],
      macos: [
        'macbook',
        'workstation mac',
        'macbook pro',
        'imac pro',
        'chromebook',
        'mac mini',
      ],
      linux: [
        'linux desktop',
        'linux laptop',
        'ubuntu server',
      ],
    };

    let osKey = 'windows';
    if (this.deviceOs.toLowerCase().includes('macos')) {
      osKey = 'macos';
    } else if (this.deviceOs.toLowerCase().includes('linux') || this.deviceOs.toLowerCase().includes('ubuntu') || this.deviceOs.toLowerCase().includes('fedora') || this.deviceOs.toLowerCase().includes('debian') || this.deviceOs.toLowerCase().includes('arch')) {
      osKey = 'linux';
    }

    const names = allNames[osKey] || allNames.windows;
    return names[Math.floor(Math.random() * names.length)];
  }

  getRandomCpuArchitecture() {
    const arches = [
      'x86_64',
      'arm64',
      'x86',
      'aarch64',
      'amd64',
      'i386',
      'ppc64',
      'riscv64',
    ];
    return arches[Math.floor(Math.random() * arches.length)];
  }

  getRandomCpuModel() {
    const allCpuModels = {
      windows: [
        'Intel(R) Core(TM) i3-10110U CPU @ 2.10GHz',
        'Intel(R) Core(TM) i5-1135G7 CPU @ 2.40GHz',
        'AMD Ryzen 5 5600X',
        'Intel(R) Core(TM) i7-10700K CPU @ 3.80GHz',
        'AMD Ryzen 7 5800X',
        'Intel(R) Core(TM) i9-11900K CPU @ 3.50GHz',
        'AMD Ryzen 9 5950X',
        'Intel(R) Xeon(R) CPU E5-2680 v4 @ 2.40GHz',
        'AMD Threadripper 3990X',
        'Intel(R) Core(TM) i5-12400F CPU @ 2.50GHz',
        'AMD Ryzen 3 3300X',
        'Qualcomm Snapdragon 8 Gen 2',
        'Intel(R) Pentium(R) Gold G6400 CPU @ 4.00GHz',
        'AMD FX-8350',
        'Intel(R) Core(TM) i7-12700K CPU @ 3.60GHz',
        'AMD Ryzen 5 7600X',
        'Intel(R) Core(TM) i3-12100F CPU @ 3.30GHz',
        'AMD Ryzen 7 7700X',
      ],
      macos: [
        'Apple M1',
        'Apple M2',
        'Apple M1 Pro',
        'Apple M3',
        'Apple A15 Bionic',
        'Apple M1 Max',
        'Intel(R) Core(TM) i7-10700K CPU @ 3.80GHz', 
        'Intel(R) Core(TM) i5-1135G7 CPU @ 2.40GHz', 
      ],
      linux: [
        'Intel(R) Core(TM) i3-10110U CPU @ 2.10GHz',
        'Intel(R) Core(TM) i5-1135G7 CPU @ 2.40GHz',
        'AMD Ryzen 5 5600X',
        'Intel(R) Core(TM) i7-10700K CPU @ 3.80GHz',
        'AMD Ryzen 7 5800X',
        'Intel(R) Core(TM) i9-11900K CPU @ 3.50GHz',
        'AMD Ryzen 9 5950X',
        'Intel(R) Xeon(R) CPU E5-2680 v4 @ 2.40GHz',
        'AMD Threadripper 3990X',
        'Intel(R) Core(TM) i5-12400F CPU @ 2.50GHz',
        'AMD Ryzen 3 3300X',
        'Qualcomm Snapdragon 8 Gen 2',
        'Intel(R) Pentium(R) Gold G6400 CPU @ 4.00GHz',
        'AMD FX-8350',
        'Intel(R) Core(TM) i7-12700K CPU @ 3.60GHz',
        'AMD Ryzen 5 7600X',
        'Intel(R) Core(TM) i3-12100F CPU @ 3.30GHz',
        'AMD Ryzen 7 7700X',
        'Apple M1', 
      ],
    };

    let osKey = 'windows';
    if (this.deviceOs.toLowerCase().includes('macos')) {
      osKey = 'macos';
    } else if (this.deviceOs.toLowerCase().includes('linux') || this.deviceOs.toLowerCase().includes('ubuntu') || this.deviceOs.toLowerCase().includes('fedora') || this.deviceOs.toLowerCase().includes('debian') || this.deviceOs.toLowerCase().includes('arch')) {
      osKey = 'linux';
    }

    const models = allCpuModels[osKey] || allCpuModels.windows;
    return models[Math.floor(Math.random() * models.length)];
  }

  getRandomCpuProcessorCount() {
    return Math.floor(Math.random() * (32 - 2 + 1)) + 2; 
  }

  addLog(message) {
    const timestamp = new Date().toLocaleTimeString();
    const logMessage = `[${timestamp}] ${chalk.cyanBright(`[Account ${this.id}]`)} ${message.replace(/\{[^}]+\}/g, '')}`;
    this.logs.push(logMessage);
    if (this.logs.length > 100) this.logs.shift();
    if (this.logPane && this.isDisplayed) {
      this.logPane.setContent(this.logs.join('\n'));
      if (this.logPane.getScrollPerc() >= 100) {
        this.logPane.setScrollPerc(100);
      }
      this.uiScreen.render();
    }
  }

  refreshDisplay() {
    if (!this.isDisplayed || !this.accountPane || !this.logPane) return;
    const statusColor = this.status === 'Mining Active' ? 'green' : this.status === 'Error' ? 'red' : 'yellow';
    const info = `
 User ID       : {magenta-fg}${this.userId}{/magenta-fg}
 Email         : {magenta-fg}${this.email}{/magenta-fg}
 Total Points  : {green-fg}${this.totalPoints}{/green-fg}
 Status        : {${statusColor}-fg}${this.status}{/}
 Next Mining   : {yellow-fg}${this.nextMining}{/yellow-fg}
 IP Address    : {cyan-fg}${this.ipAddress}{/cyan-fg}
 Proxy         : {cyan-fg}${this.proxy ? `${this.proxy.url}` : 'None'}{/cyan-fg}
 Device OS     : {cyan-fg}${this.deviceOs}{/cyan-fg}
 Device Model  : {cyan-fg}${this.deviceModel}{/cyan-fg}
 Device Name   : {cyan-fg}${this.deviceName}{/cyan-fg}
 CPU Arch      : {cyan-fg}${this.cpuArchitecture}{/cyan-fg}
 CPU Model     : {cyan-fg}${this.cpuModel}{/cyan-fg}
 CPU Count     : {cyan-fg}${this.cpuProcessorCount}{/cyan-fg}
    `;
    this.accountPane.setContent(info);
    this.logPane.setContent(this.logs.join('\n'));
    if (this.logPane.getScrollPerc() >= 100) {
      this.logPane.setScrollPerc(100);
    }
    this.uiScreen.render();
  }

  static async loadTokens() {
    const tokens = [];
    try {
      const filePath = path.join(__dirname, 'token.json');
      const data = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        parsed.forEach((item, idx) => {
          let tok = item;
          if (typeof item === 'object' && item !== null && item.token) {
            tok = item.token;
          }
          if (typeof tok !== 'string') {
            throw new Error(`Invalid token at index ${idx}: expected string or object with 'token' key.`);
          }
          tokens.push({ id: idx + 1, token: tok });
        });
      } else if (typeof parsed === 'object' && parsed !== null) {
        Object.entries(parsed).forEach(([key, token], idx) => {
          tokens.push({ id: key || idx + 1, token });
        });
      } else {
        tokens.push({ error: 'Invalid token.json format. Expected array or object of tokens.' });
      }
      if (!tokens.filter(t => !t.error).length) {
        tokens.push({ error: 'No valid tokens found in token.json.' });
      }
      return tokens;
    } catch (error) {
      tokens.push({ error: `Failed to read token.json: ${error.message}.` });
      return tokens;
    }
  }

  static async loadProxies() {
    const proxies = [];
    try {
      const filePath = path.join(__dirname, 'proxy.txt');
      const data = await fs.readFile(filePath, 'utf8');
      const lines = data.split('\n')
        .map(line => line.trim())
        .filter(line => line !== '');
      for (const line of lines) {
        const proxyRegex = /^(socks5|http|https):\/\/(?:([^:@]+):([^@]+)@)?([^:]+):(\d+)$/i;
        const match = line.match(proxyRegex);
        if (!match) {
          proxies.push({ error: `Invalid proxy format: ${line}. Expected 'socks5://[user:pass@]host:port' or 'http(s)://[user:pass@]host:port', skipping.` });
          continue;
        }
        const [, scheme, username, password, host, port] = match;
        const type = scheme.toLowerCase() === 'socks5' ? 'socks5' : 'http';
        const auth = username && password ? `${username}:${password}@` : '';
        const url = `${scheme}://${auth}${host}:${port}`;
        proxies.push({ type, url });
      }
      if (!proxies.filter(p => !p.error).length) {
        proxies.push({ error: 'No valid proxies found in proxy.txt. Running without proxy.' });
      }
      return proxies;
    } catch (error) {
      proxies.push({ error: `Failed to read proxy.txt: ${error.message}. Running without proxy.` });
      return proxies;
    }
  }

  static async loadAccountDetails() {
    try {
      const filePath = path.join(__dirname, 'detail_account.json');
      const data = await fs.readFile(filePath, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return {};
      }
      console.error(`Failed to load detail_account.json: ${error.message}`);
      return {};
    }
  }

  static async saveAccountDetails(details) {
    try {
      const filePath = path.join(__dirname, 'detail_account.json');
      await fs.writeFile(filePath, JSON.stringify(details, null, 2));
    } catch (error) {
      console.error(`Failed to save detail_account.json: ${error.message}`);
    }
  }
}

async function main() {
  const screen = blessed.screen({
    smartCSR: true,
    title: 'DataHive Auto Mining',
  });

  const headerPane = blessed.box({
    top: 0,
    left: 0,
    width: '100%',
    height: 7,
    tags: true,
    align: 'left',
  });
  screen.append(headerPane);

  function renderBanner() {
    const threshold = 80;
    const margin = Math.max(screen.width - 80, 0);
    let art = "";
    if (screen.width >= threshold) {
      art = cfonts.render('NT EXHAUST', {
        font: 'block',
        align: 'center',
        colors: ['cyan', 'magenta'],
        background: 'transparent',
        letterSpacing: 1,
        lineHeight: 1,
        space: true,
        maxLength: screen.width - margin,
      }).string;
    } else {
      art = cfonts.render('NT EXHAUST', {
        font: 'tiny',
        align: 'center',
        colors: ['cyan', 'magenta'],
        background: 'transparent',
        letterSpacing: 1,
        lineHeight: 1,
        space: true,
        maxLength: screen.width - margin,
      }).string;
    }
    headerPane.setContent(art + '\n');
    headerPane.height = Math.min(8, art.split('\n').length + 2);
  }
  renderBanner();

  const channelPane2 = blessed.box({
    top: '28%',
    left: 2,
    width: '100%',
    height: 2,
    tags: false,
    align: 'center',
  });
  channelPane2.setContent('✪ BOT DATAHIVE AUTO MINING ✪');
  screen.append(channelPane2);

  const infoPane = blessed.box({
    bottom: 0,
    left: 'center',
    width: '100%',
    height: 2,
    tags: true,
    align: 'center',
  });
  screen.append(infoPane);

  const dashTop = headerPane.height + channelPane2.height;
  const accountPane = blessed.box({
    top: dashTop,
    left: 0,
    width: '50%',
    height: '60%',
    border: { type: 'line' },
    label: ' User Info ',
    tags: true,
    style: { border: { fg: 'cyan' }, fg: 'white', bg: 'default' },
  });
  screen.append(accountPane);

  const logPane = blessed.log({
    top: dashTop,
    left: '50%',
    width: '50%',
    height: '60%',
    border: { type: 'line' },
    label: ' System Logs ',
    tags: true,
    style: { border: { fg: 'magenta' }, fg: 'white', bg: 'default' },
    scrollbar: { bg: 'blue', fg: 'white' },
    alwaysScroll: false,
    mouse: true,
    keys: true,
  });
  screen.append(logPane);

  logPane.on('keypress', (ch, key) => {
    if (key.name === 'up') {
      screen.render();
    } else if (key.name === 'down') {
      screen.render();
    } else if (key.name === 'pageup') {
      screen.render();
    } else if (key.name === 'pagedown') {
      screen.render();
    }
  });

  logPane.on('mouse', (data) => {
    if (data.action === 'wheelup') {
      screen.render();
    } else if (data.action === 'wheeldown') {
      screen.render();
    }
  });

  let tokens = await DataHiveMiner.loadTokens();
  let proxies = await DataHiveMiner.loadProxies();
  let activeIndex = 0;
  let miners = [];

  function updateMiners() {
    miners.forEach(miner => {
      if (miner.countdownInterval) clearInterval(miner.countdownInterval);
      if (miner.miningInterval) clearInterval(miner.miningInterval);
    });
    miners = tokens.map((token, idx) => {
      const proxyEntry = proxies[idx % proxies.length] || null;
      const proxy = proxyEntry && !proxyEntry.error ? { ...proxyEntry } : null;
      const miner = new DataHiveMiner(token.token, proxy, token.id);
      miner.uiScreen = screen;
      miner.accountPane = accountPane;
      miner.logPane = logPane;
      if (proxyEntry && proxyEntry.error) {
        miner.addLog(chalk.yellow(proxyEntry.error));
      }
      return miner;
    });

    if (miners.length > 0) {
      miners[activeIndex].isDisplayed = true;
      miners[activeIndex].addLog(chalk.magentaBright('Miner Initialized Successfully'));
      miners[activeIndex].refreshDisplay();
      miners.forEach(miner => miner.start());
    } else {
      logPane.setContent('No valid tokens found in token.json.\nPress \'q\' or Ctrl+C to exit.');
      accountPane.setContent('');
      screen.render();
    }
  }

  updateMiners();

  if (!miners.length) {
    screen.key(['escape', 'q', 'C-c'], () => {
      screen.destroy();
      process.exit(0);
    });
    screen.render();
    return;
  }

  infoPane.setContent(`Current Account: ${miners.length > 0 ? activeIndex + 1 : 0}/${miners.length} | Use Left/Right arrow keys to switch accounts.`);

  screen.key(['escape', 'q', 'C-c'], () => {
    miners.forEach(miner => {
      if (miner.countdownInterval) clearInterval(miner.countdownInterval);
      if (miner.miningInterval) clearInterval(miner.miningInterval);
      miner.addLog(chalk.yellow('Miner stopped'));
    });
    screen.destroy();
    process.exit(0);
  });

  screen.key(['right'], () => {
    if (miners.length === 0) return;
    miners[activeIndex].isDisplayed = false;
    activeIndex = (activeIndex + 1) % miners.length;
    miners[activeIndex].isDisplayed = true;
    miners[activeIndex].refreshDisplay();
    infoPane.setContent(`Current Account: ${activeIndex + 1}/${miners.length} | Use Left/Right arrow keys to switch accounts.`);
    screen.render();
  });

  screen.key(['left'], () => {
    if (miners.length === 0) return;
    miners[activeIndex].isDisplayed = false;
    activeIndex = (activeIndex - 1 + miners.length) % miners.length;
    miners[activeIndex].isDisplayed = true;
    miners[activeIndex].refreshDisplay();
    infoPane.setContent(`Current Account: ${activeIndex + 1}/${miners.length} | Use Left/Right arrow keys to switch accounts.`);
    screen.render();
  });

  screen.key(['tab'], () => {
    logPane.focus();
    screen.render();
  });

  screen.on('resize', () => {
    renderBanner();
    headerPane.width = '100%';
    channelPane2.top = headerPane.height;
    accountPane.top = dashTop;
    logPane.top = dashTop;
    screen.render();
  });

  screen.render();
}

main().catch(error => {
  console.error(`[ERROR] Failed to start: ${error.message}`);
  const screen = blessed.screen({ smartCSR: true, title: 'DataHive Miner' });
  const logPane = blessed.box({
    top: 'center',
    left: 'center',
    width: '80%',
    height: '100%',
    border: { type: 'line' },
    label: ' System Logs ',
    content: `Failed to start: ${error.message}\nPlease fix the issue and restart.\nPress 'q' or Ctrl+C to exit`,
    style: { border: { fg: 'red' }, fg: 'blue', bg: 'default' },
  });
  screen.append(logPane);
  screen.key(['escape', 'q', 'C-c'], () => {
    screen.destroy();
    process.exit(0);
  });
  screen.render();
});