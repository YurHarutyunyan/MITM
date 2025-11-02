import { URL } from 'url';

/**
 * HTTP Request/Response Parser
 * Parses HTTP traffic for logging and analysis
 */
export class HTTPParser {
  parseRequest(data) {
    try {
      // Try to decode as UTF-8
      let text;
      if (Buffer.isBuffer(data)) {
        text = data.toString('utf8');
      } else if (typeof data === 'string') {
        text = data;
      } else {
        return null;
      }
      
      // Split into lines
      const lines = text.split('\r\n');
      if (lines.length === 1) {
        // Try with just \n
        const lines2 = text.split('\n');
        if (lines2.length > 1) {
          lines2.push(...lines);
          lines.length = 0;
          lines.push(...lines2);
        }
      }
      
      if (!lines || !lines[0]) {
        return null;
      }
      
      // Parse request line: METHOD PATH HTTP/VERSION
      const requestLine = lines[0].trim();
      const parts = requestLine.split(/\s+/);
      
      if (parts.length < 2) {
        return null;
      }
      
      const method = parts[0];
      const fullPath = parts[1];
      const version = parts[2] || 'HTTP/1.1';
      
      // Parse headers
      const headers = {};
      let bodyStart = 0;
      
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) {
          bodyStart = i + 1;
          break;
        }
        if (line.includes(':')) {
          const colonIndex = line.indexOf(':');
          const key = line.substring(0, colonIndex).trim().toLowerCase();
          const value = line.substring(colonIndex + 1).trim();
          headers[key] = value;
        }
      }
      
      // Parse body if present
      let body = '';
      if (bodyStart < lines.length) {
        body = lines.slice(bodyStart).join('\r\n');
      }
      
      // Extract host
      const host = headers.host || '';
      
      // Parse query parameters
      let queryParams = {};
      try {
        const parsedUrl = new URL(fullPath, `http://${host}`);
        const params = parsedUrl.searchParams;
        queryParams = {};
        for (const [key, value] of params.entries()) {
          queryParams[key] = value;
        }
      } catch (e) {
        // If URL parsing fails, try basic query string parsing
        if (fullPath.includes('?')) {
          const queryString = fullPath.split('?')[1].split('#')[0];
          const pairs = queryString.split('&');
          for (const pair of pairs) {
            const [key, value] = pair.split('=');
            if (key) {
              queryParams[decodeURIComponent(key)] = decodeURIComponent(value || '');
            }
          }
        }
      }
      
      // Extract path without query
      let path = fullPath;
      if (path.includes('?')) {
        path = path.split('?')[0];
      }
      if (path.includes('#')) {
        path = path.split('#')[0];
      }
      
      return {
        method,
        path,
        fullPath,
        version,
        host,
        headers,
        queryParams,
        body: body.substring(0, 500), // Limit body size
        bodyLength: body.length
      };
    } catch (e) {
      return null;
    }
  }
  
  parseResponse(data) {
    try {
      // Try to decode as UTF-8
      let text;
      if (Buffer.isBuffer(data)) {
        text = data.toString('utf8');
      } else if (typeof data === 'string') {
        text = data;
      } else {
        return null;
      }
      
      // Split into lines
      const lines = text.split('\r\n');
      if (lines.length === 1) {
        const lines2 = text.split('\n');
        if (lines2.length > 1) {
          lines.length = 0;
          lines.push(...lines2);
        }
      }
      
      if (!lines || !lines[0]) {
        return null;
      }
      
      // Parse status line: HTTP/VERSION STATUS_CODE STATUS_TEXT
      const statusLine = lines[0].trim();
      const parts = statusLine.split(/\s+/, 3);
      
      if (parts.length < 2) {
        return null;
      }
      
      const version = parts[0];
      const statusCode = parts[1];
      const statusText = parts[2] || '';
      
      // Parse headers
      const headers = {};
      let bodyStart = 0;
      
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) {
          bodyStart = i + 1;
          break;
        }
        if (line.includes(':')) {
          const colonIndex = line.indexOf(':');
          const key = line.substring(0, colonIndex).trim().toLowerCase();
          const value = line.substring(colonIndex + 1).trim();
          headers[key] = value;
        }
      }
      
      // Parse body if present
      let body = '';
      if (bodyStart < lines.length) {
        body = lines.slice(bodyStart).join('\r\n');
      }
      
      return {
        version,
        status: `${statusCode} ${statusText}`,
        statusCode: parseInt(statusCode, 10),
        headers,
        body: body.substring(0, 500), // Limit body size
        bodyLength: body.length
      };
    } catch (e) {
      return null;
    }
  }
}

