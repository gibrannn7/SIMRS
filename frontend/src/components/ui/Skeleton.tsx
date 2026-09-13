import React from "react";

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

export function Skeleton({ className = "", ...props }: SkeletonProps) {
  return (
    <div
      className={`bg-zinc-200/70 dark:bg-zinc-800/60 animate-pulse rounded-md ${className}`}
      {...props}
    />
  );
}
