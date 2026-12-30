/**
 * Remotion Studio & CLI configuration for tiktok-video-hq.
 * Configures ANGLE OpenGL renderer so @remotion/three WebGL compositions
 * render deterministically in headless Linux CI (GitHub Actions ubuntu-latest).
 *
 * All configuration options: https://remotion.dev/docs/config
 */
import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setChromiumOpenGlRenderer("angle");
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
