# XScore Docker Startup Guide

Quick guide to run XScore in a Docker container.

## Prerequisites

- Docker and Docker Compose installed
- Internet access (for BookiesAPI)

## Quick Start

```bash
# 1. Copy environment file
cp .env.demo .env

# 2. Build and start (only the xscore service)
docker-compose up -d --build xscore

# 3. Verify it's running
curl http://localhost:3356/api/health
```

The application will be available at: **http://your-server-ip:3356**

## Configuration

### Environment Variables (.env)

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST_PORT` | 3356 | Port to expose the application |
| `EXTERNAL_API_USERNAME` | gogowo | BookiesAPI username |
| `EXTERNAL_API_KEY` | (set) | BookiesAPI key |
| `SESSION_SECRET` | demo-* | Session encryption key |
| `JWT_SECRET` | demo-* | JWT signing key |

### Changing the Port

Edit `.env`:
```bash
HOST_PORT=8080
```

Then restart:
```bash
docker-compose up -d --build xscore
```

## Management Commands

### Start
```bash
docker-compose up -d xscore
```

### Stop
```bash
docker-compose stop xscore
```

### Remove Container
```bash
docker-compose rm -f xscore
```

### View Logs
```bash
docker-compose logs -f xscore
```

### Restart
```bash
docker-compose restart xscore
```

### Rebuild (after code changes)
```bash
docker-compose up -d --build xscore
```

### Check Status
```bash
docker-compose ps
docker stats xscore-demo
```

### Access Container Shell
```bash
docker exec -it xscore-demo sh
```

## Health Check

The application exposes a health endpoint:
```bash
curl http://localhost:3356/api/health
```

Expected response:
```json
{"status":"ok","timestamp":"..."}
```

## Data Persistence

Data is stored in Docker volumes:
- **Database**: `xscore-demo-data` (SQLite)
- **Logs**: `xscore-demo-logs`

### Reset All Data
```bash
docker-compose stop xscore
docker-compose rm -f xscore
docker volume rm xscore-demo-data xscore-demo-logs
docker-compose up -d --build xscore
```

## Troubleshooting

### Container won't start
```bash
# Check logs for errors
docker-compose logs xscore

# Common issues:
# - Port already in use: change HOST_PORT in .env
# - Build failed: run docker-compose build --no-cache
```

### No live data
- Check API credentials in `.env`
- Verify internet connectivity
- Check logs: `docker-compose logs xscore | grep -i error`

### Can't access the app
1. Verify container is running: `docker-compose ps`
2. Check port mapping: `docker port xscore-demo`
3. Test locally: `curl http://localhost:3356/api/health`
4. Check firewall allows port 3356

### Slow initial load
- First request may take a few seconds while data is fetched
- Subsequent requests use cached data

## Architecture

```
                     Internet
                         |
                         v
+------------------------------------------------+
|  Server                                         |
|                                                 |
|  +------------------------------------------+  |
|  |  xscore-demo container                   |  |
|  |                                          |  |
|  |  Express Server (:3000 internal)         |  |
|  |    |-- REST API (/api/*)                 |  |
|  |    |-- WebSocket (/ws)                   |  |
|  |    |-- Static files (React frontend)    |  |
|  |                                          |  |
|  |  Polling Service --> BookiesAPI          |  |
|  |                                          |  |
|  |  SQLite Database (volume)                |  |
|  +------------------------------------------+  |
|                    |                            |
|              Port 3356                          |
+------------------------------------------------+
                     |
                     v
              http://server-ip:3356
```

## Production Notes

For production deployments:

1. **Change secrets** in `.env`:
   ```bash
   SESSION_SECRET=<random-64-char-string>
   JWT_SECRET=<random-64-char-string>
   ```

2. **Use a reverse proxy** (nginx) for:
   - SSL/TLS termination
   - Additional security headers
   - Load balancing

3. **Monitor the container**:
   ```bash
   docker stats xscore-demo
   docker-compose logs -f --tail=100 xscore
   ```
