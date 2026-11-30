// Package config reads the service's configuration from the process environment — mise's
// [env] locally (secrets in the gitignored local mise file), the platform's in production.
// There is no dotenv file.
package config

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strconv"
)

// Config is everything the process needs to start.
type Config struct {
	Port        int
	LogLevel    slog.Level
	DatabaseURL string
}

// ErrMissing is returned (wrapped) when a required variable is not set.
var ErrMissing = errors.New("is not set")

// FromEnv reads the real process environment.
func FromEnv() (Config, error) {
	return FromLookup(os.LookupEnv)
}

// FromLookup is the parsing half, taking the lookup as a function so tests never touch the
// process environment (which every test in the binary shares).
func FromLookup(lookup func(string) (string, bool)) (Config, error) {
	cfg := Config{Port: 3000, LogLevel: slog.LevelInfo}
	if v, ok := lookup("PORT"); ok {
		port, err := strconv.Atoi(v)
		if err != nil || port < 1 || port > 65535 {
			return Config{}, fmt.Errorf("PORT is not a valid port: %q", v)
		}
		cfg.Port = port
	}
	if v, ok := lookup("LOG_LEVEL"); ok {
		if err := cfg.LogLevel.UnmarshalText([]byte(v)); err != nil {
			return Config{}, fmt.Errorf("LOG_LEVEL is not a level (debug, info, warn, error): %q", v)
		}
	}
	url, ok := lookup("DATABASE_URL")
	if !ok || url == "" {
		return Config{}, fmt.Errorf("DATABASE_URL %w", ErrMissing)
	}
	cfg.DatabaseURL = url
	return cfg, nil
}
