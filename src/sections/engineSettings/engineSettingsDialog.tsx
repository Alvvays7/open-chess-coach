import { asset } from "@/lib/asset";
import Slider from "@/components/slider";
import { EngineName } from "@/types/enums";
import {
  MenuItem,
  Select,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  FormControl,
  InputLabel,
  OutlinedInput,
  DialogActions,
  Typography,
  Grid2 as Grid,
  Box,
  useTheme,
} from "@mui/material";
import {
  engineNameAtom,
  engineDepthAtom,
  engineMultiPvAtom,
  engineWorkersNbAtom,
} from "../analysis/states";
import ArrowOptions from "./arrowOptions";
import { useAtomLocalStorage } from "@/hooks/useAtomLocalStorage";
import { useEffect, useState } from "react";
import {
  ADVANCED_FROM,
  CoachLevelSetting,
  DEEP_DEPTH,
  knownRating,
  levelForRating,
  loadLevelSetting,
  saveLevelSetting,
} from "@/lib/coachLevel";
import { isEngineSupported } from "@/lib/engine/shared";
import { Stockfish16_1 } from "@/lib/engine/stockfish16_1";
import { useAtom } from "jotai";
import { boardHueAtom, pieceSetAtom } from "@/components/board/states";
import Image from "next/image";
import {
  DEFAULT_ENGINE,
  ENGINE_LABELS,
  PIECE_SETS,
  STRONGEST_ENGINE,
} from "@/constants";
import { getRecommendedWorkersNb } from "@/lib/engine/worker";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function EngineSettingsDialog({ open, onClose }: Props) {
  const [depth, setDepth] = useAtomLocalStorage(
    // "-v2": the default depth went from 14 to 18; don't keep the old saved default.
    "engine-depth-v2",
    engineDepthAtom
  );
  const [multiPv, setMultiPv] = useAtomLocalStorage(
    "engine-multi-pv",
    engineMultiPvAtom
  );
  const [engineName, setEngineName] = useAtomLocalStorage(
    "engine-name",
    engineNameAtom
  );
  const [boardHue, setBoardHue] = useAtom(boardHueAtom);
  const [pieceSet, setPieceSet] = useAtom(pieceSetAtom);
  const [engineWorkersNb, setEngineWorkersNb] = useAtom(engineWorkersNbAtom);

  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";

  // How the coach talks: automatic from your rating, or your choice.
  const [levelSetting, setLevelSetting] = useState<CoachLevelSetting>("auto");
  const [rating, setRating] = useState<number | undefined>();
  useEffect(() => {
    if (!open) return;
    setLevelSetting(loadLevelSetting());
    setRating(knownRating());
  }, [open]);
  const autoLevel = levelForRating(rating);
  const advanced =
    levelSetting === "advanced" ||
    (levelSetting === "auto" && autoLevel === "advanced");

  useEffect(() => {
    if (!isEngineSupported(engineName)) {
      if (Stockfish16_1.isSupported()) {
        setEngineName(EngineName.Stockfish16_1Lite);
      } else {
        setEngineName(EngineName.Stockfish11);
      }
    }
  }, [setEngineName, engineName]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle variant="h5" sx={{ paddingBottom: 1 }}>
        Settings
      </DialogTitle>
      <DialogContent sx={{ paddingBottom: 0 }}>
        <Grid
          container
          justifyContent="center"
          alignItems="center"
          paddingTop={1}
          spacing={3}
          size={12}
        >
          <Grid
            container
            justifyContent="center"
            size={{ xs: 12, sm: 7, md: 8 }}
          >
            <Typography variant="body2">
              {ENGINE_LABELS[DEFAULT_ENGINE].small} is the default engine if
              your device supports its requirements. It offers the best balance
              between speed and strength.{" "}
              {ENGINE_LABELS[STRONGEST_ENGINE].small} is the strongest engine
              available. Note that it needs a one-time download of{" "}
              {ENGINE_LABELS[STRONGEST_ENGINE].sizeMb}MB and is much more
              compute intensive.
            </Typography>
          </Grid>

          <Grid
            container
            justifyContent="center"
            size={{ xs: 12, sm: 5, md: 4 }}
          >
            <FormControl variant="outlined">
              <InputLabel id="dialog-select-label">Engine</InputLabel>
              <Select
                labelId="dialog-select-label"
                id="dialog-select"
                displayEmpty
                input={<OutlinedInput label="Engine" />}
                value={engineName}
                onChange={(e) => setEngineName(e.target.value as EngineName)}
                sx={{ width: 280, maxWidth: "100%" }}
              >
                {Object.values(EngineName).map((engine) => (
                  <MenuItem
                    key={engine}
                    value={engine}
                    disabled={!isEngineSupported(engine)}
                  >
                    {ENGINE_LABELS[engine].full}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid
            container
            justifyContent="center"
            size={{ xs: 12, sm: 7, md: 8 }}
          >
            <FormControl variant="outlined">
              <InputLabel id="coach-level-label">Coach style</InputLabel>
              <Select
                labelId="coach-level-label"
                input={<OutlinedInput label="Coach style" />}
                value={levelSetting}
                onChange={(e) => {
                  const v = e.target.value as CoachLevelSetting;
                  setLevelSetting(v);
                  saveLevelSetting(v);
                }}
                sx={{ width: 320, maxWidth: "100%" }}
              >
                <MenuItem value="auto">
                  Automatic
                  {rating
                    ? ` (about ${rating} Chess.com rapid: ${autoLevel === "advanced" ? "advanced" : "plain words"})`
                    : " (from your rating)"}
                </MenuItem>
                <MenuItem value="club">
                  Plain words (up to {ADVANCED_FROM})
                </MenuItem>
                <MenuItem value="advanced">
                  Advanced ({ADVANCED_FROM}+): evals and engine lines
                </MenuItem>
              </Select>
            </FormControl>
          </Grid>

          {advanced &&
            (engineName !== STRONGEST_ENGINE || depth < DEEP_DEPTH) && (
              <Grid size={12}>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  textAlign="center"
                >
                  For a {ADVANCED_FROM}+ player: a depth of {DEEP_DEPTH} or more
                  catches subtler mistakes, and{" "}
                  {ENGINE_LABELS[STRONGEST_ENGINE].small} gives the strongest
                  check. Both make reviews slower.
                  {depth < DEEP_DEPTH && (
                    <Button
                      size="small"
                      onClick={() => setDepth(DEEP_DEPTH)}
                      sx={{ ml: 1 }}
                    >
                      Set depth {DEEP_DEPTH}
                    </Button>
                  )}
                </Typography>
              </Grid>
            )}

          <Slider
            label="Maximum depth"
            value={depth}
            setValue={setDepth}
            min={10}
            max={30}
            marksFilter={2}
          />

          <Slider
            label="Number of lines"
            value={multiPv}
            setValue={setMultiPv}
            min={2}
            max={6}
            marksFilter={1}
            size={6}
          />

          <ArrowOptions />

          <Grid
            container
            justifyContent="center"
            size={{ xs: 12, sm: 8, md: 9 }}
          >
            <Slider
              label="Board hue"
              value={boardHue}
              setValue={setBoardHue}
              min={0}
              max={360}
            />
          </Grid>

          <Grid
            container
            justifyContent="center"
            alignItems="center"
            size={{ xs: 12, sm: 4, md: 3 }}
          >
            <FormControl variant="outlined">
              <InputLabel id="dialog-select-label">Piece set</InputLabel>
              <Select
                labelId="dialog-select-label"
                id="dialog-select"
                displayEmpty
                input={<OutlinedInput label="Piece set" />}
                value={pieceSet}
                onChange={(e) =>
                  setPieceSet(e.target.value as (typeof PIECE_SETS)[number])
                }
                sx={{ width: 200, maxWidth: "100%" }}
              >
                {PIECE_SETS.map((name) => (
                  <MenuItem key={name} value={name}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Image
                        loading="lazy"
                        src={asset(
                          `piece/${name}/${isDarkMode ? "w" : "b"}N.svg`
                        )}
                        alt={`${name} knight`}
                        width={24}
                        height={24}
                      />
                      {name}
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid
            container
            justifyContent="center"
            alignItems="center"
            size={{ xs: 12, md: 11 }}
          >
            <Slider
              label="Number of threads"
              value={engineWorkersNb}
              setValue={setEngineWorkersNb}
              min={1}
              max={12}
              marksFilter={1}
              infoContent={
                <>
                  More threads means faster analysis, but only if your device
                  can handle them, otherwise it may have the opposite effect.
                  The estimated optimal value for your device is{" "}
                  {getRecommendedWorkersNb()}. Due to privacy restrictions in
                  some browsers, this value might be underestimated. Don't
                  hesitate to try different values to find the best one for your
                  device.
                </>
              }
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ m: 1 }}>
        <Button variant="contained" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
