#!/usr/bin/env node

import { Command } from 'commander';
import { MITMProxy } from './proxy.js';
import logger from './logger.js';

const program = new Command();

program
  .name('mitm-proxy')
  .description('MITM Proxy for HTTPS interception - Authorized security testing only')
  .version('1.0.0')
  .option('-p, --port <port>', 'Port to listen on', '8080')
  .option('-c, --ca-cert <path>', 'Path to CA certificate', './certs/ca-cert.pem')
  .option('-k, --ca-key <path>', 'Path to CA private key', './certs/ca-key.pem')
  .option('-l, --log-level <level>', 'Logging level (error, warn, info, debug)', 'info')
  .option('-o, --output <file>', 'Output file for intercepted data', 'intercepted_data.json')
  .action(async (options) => {
    // Set log level
    logger.level = options.logLevel;
    
    // Warn about legal use
    console.log('\n⚠️  LEGAL WARNING ⚠️');
    console.log('This tool is for AUTHORIZED security testing, debugging, and');
    console.log('educational purposes ONLY. Unauthorized use is illegal.\n');
    
    // Create proxy instance
    const proxy = new MITMProxy({
      port: parseInt(options.port, 10),
      caCertPath: options.caCert,
      caKeyPath: options.caKey
    });
    
    // Handle graceful shutdown
    const shutdown = async (signal) => {
      logger.info(`\nReceived ${signal}, shutting down gracefully...`);
      try {
        // Set timeout for shutdown
        const shutdownTimeout = setTimeout(() => {
          logger.info('Shutdown timeout - forcing exit');
          proxy.saveInterceptedData(options.output);
          process.exit(0);
        }, 3000);
        
        await proxy.stop();
        clearTimeout(shutdownTimeout);
        proxy.saveInterceptedData(options.output);
        process.exit(0);
      } catch (err) {
        logger.error(`Error during shutdown: ${err.message}`);
        process.exit(1);
      }
    };
    
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    
    // Start proxy
    try {
      await proxy.start();
    } catch (err) {
      logger.error(`Failed to start proxy: ${err.message}`);
      process.exit(1);
    }
  });

program.parse(process.argv);

