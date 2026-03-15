# TURN Server Setup (coturn)

## Установка

### Ubuntu/Debian
```bash
sudo apt update && sudo apt install -y coturn
```

### Docker
```bash
docker run -d --name coturn --network host coturn/coturn -n \
  --realm=messenger-potuzhno.local \
  --listening-port=3478 \
  --lt-cred-mech \
  --user=turnuser:turnpassword
```

## Запуск

```bash
sudo turnserver -c /etc/turnserver.conf
```

## Проверка

```bash
turnutils_uclient -u turnuser -w turnpassword -T localhost
```
