# Run ZeroSheet on Unraid

Use [`unraid/zerosheet.xml`](../unraid/zerosheet.xml) with Unraid's native Docker Manager to pull the multi-arch GHCR image (`ghcr.io/metalingusman/zerosheet:latest`). No Community Applications plugin, Compose plugin, or template authoring mode is required.

Because the repository is private, the GHCR package is **private** by default and Unraid must authenticate with `ghcr.io` using a GitHub Personal Access Token (PAT) with `read:packages` scope.

## Before installing

- Enable Docker in Unraid and confirm the server is reachable over SSH.
- Create a GitHub Personal Access Token (classic) with at least `read:packages` scope (or reuse an existing token already stored on your Unraid server for other private `ghcr.io/metalingusman/*` images). Do not embed tokens in the XML template or leave them in shell history.
- Replace `tower.local` below with your Unraid server's hostname or IP address.
- If moving existing profiles or custom loads, export the app's JSON backup first. Browser storage is separate for each scheme, hostname, and port. Data at `http://localhost:8080` will not appear automatically at `http://tower.local:8080`.

ZeroSheet has no built-in authentication or HTTPS listener. These instructions expose it on the LAN; do not forward its port to the internet without placing it behind an authenticated reverse proxy.

## 1. Authenticate Unraid with GHCR and test the pull

If Unraid is already logged into `ghcr.io` for other private `metalingusman` images, you can skip `docker login` and test `docker pull` directly.

Otherwise, SSH into Unraid and authenticate with your GitHub username and `read:packages` PAT (stdin keeps the token out of command arguments and shell history):

```bash
ssh "root@tower.local"
docker login ghcr.io -u metalingusman --password-stdin
```

Paste the PAT, press Enter, then press `Ctrl+D`. Verify Unraid can pull the `linux/amd64` manifest:

```bash
docker pull ghcr.io/metalingusman/zerosheet:latest
docker image inspect ghcr.io/metalingusman/zerosheet:latest \
  --format '{{.Os}}/{{.Architecture}}'
```

Confirm the output reports `linux/amd64` before continuing. `docker login` stores credentials in `/root/.docker/config.json` on the server so subsequent pulls and Unraid UI updates work automatically.

## 2. Install the XML template

For the first installation, run from the repository root on your workstation:

```bash
UNRAID_HOST=tower.local

ssh "root@$UNRAID_HOST" \
  'mkdir -p /boot/config/plugins/dockerMan/templates-user &&
   test ! -e /boot/config/plugins/dockerMan/templates-user/my-zerosheet.xml &&
   cat > /boot/config/plugins/dockerMan/templates-user/my-zerosheet.xml' \
  < unraid/zerosheet.xml
```

The command refuses to overwrite an existing `my-zerosheet.xml`. If that file already exists, use the saved user template instead. Back it up before deliberately replacing it: Unraid saves choices such as the host port in that file.

Only the small XML file belongs on the boot flash drive. Do not copy the source tree or `node_modules` there.

## 3. Add the container in Unraid

1. Open the **Docker** tab and choose **Add Container**.
2. In the **Template** dropdown, select `zerosheet` under **User templates**. If the page was already open when the XML was copied, reload it.
3. Keep **Repository** at `ghcr.io/metalingusman/zerosheet:latest` and **Network Type** at `Bridge`. Leave privileged mode off.
4. Set **Web UI Port** to an unused host port, such as `8080`. Leave the container port at `80`. No path, device, or environment-variable mappings need to be added.
5. Create the container, then return to the Docker tab.
6. Wait for the container to become healthy. Click its icon and choose **WebUI**, or browse to `http://UNRAID_HOST:8080`, substituting the actual hostname and chosen host port.
7. Enable **Auto-Start** for `zerosheet` if it should start with Unraid's array. Startup is managed by Unraid, not by running Compose alongside this container.

If a container named `zerosheet` already exists, do not create a second deployment with the same name. Stop the old deployment and record its settings before replacing it.

Verify from Unraid's terminal, substituting the chosen host port if necessary:

```bash
docker inspect zerosheet --format '{{.State.Health.Status}}'
curl -sI http://127.0.0.1:8080/
```

Expect `healthy` and `HTTP/1.1 200 OK`. Also confirm WebUI uses the selected host port, the target preview loads, and a PDF can be downloaded.

## User data and backups

Profiles, custom loads, and the last-used configuration live in the browser's `localStorage`. There is no server-side database or appdata directory to mount or back up. Do not add a `/config` or `/usr/share/nginx/html` mapping; the application files are already inside the image.

Use the app's JSON backup export/import to move profiles and custom loads between browsers or addresses. Use a shared configuration URL to carry an individual target setup. Keeping the same browser and origin preserves browser data across container replacement; clearing browser data does not.

## Updates and recovery

Every push to `main` (and `v*` tag) that passes CI builds and pushes a new multi-arch image to `ghcr.io/metalingusman/zerosheet`.

- **Normal updates**: Once `ghcr.io` credentials are configured on Unraid, use **Update** or **Force Update** on the `zerosheet` container in Unraid's Docker tab to pull the latest `:latest` image and recreate the container.
- **Pinning or rolling back**: Every build is also tagged with `sha-<short>` (and semver tags such as `1.2.3`, `1.2`, `1` for `v*` releases). Edit the container's **Repository** field in Unraid to pin a specific tag if needed.
- **Image-store recovery**: If Unraid's Docker image store is rebuilt, re-authenticate with `docker login ghcr.io` if `/root/.docker/config.json` was reset, then use **Docker → Add Container** with the saved `my-zerosheet` user template. Browser data is unaffected as long as its browser storage and origin are preserved.
- **Pull / `unauthorized` errors**: Verify `docker pull ghcr.io/metalingusman/zerosheet:latest` from Unraid's terminal. If it fails with `unauthorized` or `denied`, re-run `docker login ghcr.io -u <github-username> --password-stdin` with an unexpired PAT that has `read:packages` scope.

## References

- [Working with the GitHub Container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Unraid container configuration and Auto-Start](https://docs.unraid.net/unraid-os/using-unraid-to/run-docker-containers/managing-and-customizing-containers/)
- [Unraid Docker template XML format](https://forums.unraid.net/topic/38619-docker-template-xml-schema/)
