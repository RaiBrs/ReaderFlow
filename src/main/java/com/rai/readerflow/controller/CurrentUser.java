package com.rai.readerflow.controller;

import java.security.Principal;
import java.util.UUID;

final class CurrentUser {
    private CurrentUser() {}

    static UUID ownerId(Principal principal) {
        return UUID.fromString(principal.getName());
    }
}
