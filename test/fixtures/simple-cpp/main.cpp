#include <iostream>
#include "service.hpp"

int main() {
    Service service;
    service.publish("service.started");
    std::cout << getenv("FEATURE_CPP_MODE") << std::endl;
    return 0;
}
