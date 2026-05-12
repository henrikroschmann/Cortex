#pragma once

class Service {
public:
    void publish(const char* eventName);
    void subscribe(const char* eventName);
};
