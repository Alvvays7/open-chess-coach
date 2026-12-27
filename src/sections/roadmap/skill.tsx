// One skill to tick off, with where it went wrong in your games.
import { RoadmapSkill } from "@/data/roadmap";
import { asset } from "@/lib/asset";
import { reviewLink } from "@/lib/nextStep";
import { Box, Checkbox, Chip, Link, Stack, Typography } from "@mui/material";
import Image from "next/image";
import NextLink from "next/link";
import { useState } from "react";
import { Roadmap } from "./useRoadmap";

const SHOWN = 4;

interface Props {
  skill: RoadmapSkill;
  roadmap: Roadmap;
}

export default function Skill({ skill, roadmap }: Props) {
  const [open, setOpen] = useState(false);
  const done = roadmap.done.includes(skill.id);
  const mine = roadmap.errors.filter((e) =>
    skill.tags?.some((t) => e.tags.includes(t))
  );

  return (
    <Stack direction="row" alignItems="flex-start" mb={1}>
      <Checkbox
        size="small"
        checked={done}
        onChange={() => roadmap.toggleSkill(skill.id)}
        slotProps={{ input: { "aria-label": skill.text } }}
        sx={{ mt: -0.75, ml: -1 }}
      />
      <Box minWidth={0}>
        <Typography
          fontSize="0.95rem"
          color={done ? "text.secondary" : undefined}
          sx={{ textDecoration: done ? "line-through" : undefined }}
        >
          {skill.text}
        </Typography>
        <Stack direction="row" columnGap={1.5} flexWrap="wrap" mt={0.25}>
          {mine.length > 0 && (
            <Link
              component="button"
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              fontSize="0.8rem"
              color="text.secondary"
            >
              {mine.length} in your games
            </Link>
          )}
          {skill.resources?.map((r) => (
            <Link
              key={r.url}
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
              fontSize="0.8rem"
              color="text.secondary"
            >
              {r.label} ↗
            </Link>
          ))}
        </Stack>
        {open && (
          <Stack direction="row" gap={0.75} flexWrap="wrap" mt={0.75}>
            {mine.slice(0, SHOWN).map((e) => (
              <Chip
                key={`${e.recordId}:${e.ply}`}
                component={NextLink}
                href={reviewLink(e.recordId, e.ply)}
                clickable
                size="small"
                variant="outlined"
                icon={
                  e.classification ? (
                    <Image
                      src={asset(`icons/${e.classification}.png`)}
                      alt=""
                      width={14}
                      height={14}
                    />
                  ) : undefined
                }
                label={`${e.label} vs ${e.opponent}`}
                sx={{ maxWidth: 260 }}
              />
            ))}
            {mine.length > SHOWN && (
              <Typography
                fontSize="0.8rem"
                color="text.secondary"
                alignSelf="center"
              >
                +{mine.length - SHOWN} more
              </Typography>
            )}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
